import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SafeFetchError,
  assertPublicHttpsUrl,
  hostnameIsBlocked,
  isBlockedIp,
  safeFetchHtml,
} from "./safe-fetch.ts";

const PUBLIC_LOOKUP = async () => ["93.184.216.34"];

function htmlResponse(body: string, init: ResponseInit = {}): Response {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", ...(init.headers ?? {}) },
    ...init,
  });
}

async function expectBlocked(url: string, lookup = PUBLIC_LOOKUP): Promise<SafeFetchError> {
  try {
    await safeFetchHtml(url, {
      lookup,
      fetch: (async () => htmlResponse("<html></html>")) as typeof fetch,
    });
    assert.fail(`expected ${url} to be blocked`);
  } catch (error) {
    assert.ok(error instanceof SafeFetchError, String(error));
    return error;
  }
}

describe("isBlockedIp", () => {
  it("blocks loopback, RFC1918, link-local, and metadata IPv4", () => {
    for (const ip of [
      "127.0.0.1",
      "127.1.2.3",
      "10.0.0.1",
      "10.255.255.255",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.0.1",
      "169.254.169.254",
      "0.0.0.0",
      "100.64.0.1",
    ]) {
      assert.equal(isBlockedIp(ip), true, ip);
    }
  });

  it("blocks IPv6 loopback, unique-local, link-local, and mapped private IPv4", () => {
    for (const ip of [
      "::1",
      "::",
      "fc00::1",
      "fd12:3456:789a::1",
      "fe80::1",
      "fe80::1%eth0",
      "::ffff:127.0.0.1",
      "::ffff:10.0.0.1",
      "::ffff:169.254.169.254",
      "::ffff:192.168.0.1",
      "fd00:ec2::254",
    ]) {
      assert.equal(isBlockedIp(ip), true, ip);
    }
  });

  it("allows public unicast addresses", () => {
    assert.equal(isBlockedIp("93.184.216.34"), false);
    assert.equal(isBlockedIp("8.8.8.8"), false);
    assert.equal(isBlockedIp("2001:4860:4860::8888"), false);
  });
});

describe("hostnameIsBlocked", () => {
  it("blocks localhost names and encoded loopback", () => {
    assert.equal(hostnameIsBlocked("localhost"), true);
    assert.equal(hostnameIsBlocked("foo.localhost"), true);
    assert.equal(hostnameIsBlocked("metadata.google.internal"), true);
    assert.equal(hostnameIsBlocked("2130706433"), true);
    assert.equal(hostnameIsBlocked("example.com"), false);
  });
});

describe("safeFetchHtml SSRF blocking", () => {
  it("rejects non-https URLs", async () => {
    const error = await expectBlocked("http://example.com/item");
    assert.equal(error.code, "https_only");
  });

  it("rejects localhost hostnames and loopback IPs", async () => {
    assert.equal((await expectBlocked("https://localhost/admin")).code, "blocked_host");
    assert.equal((await expectBlocked("https://127.0.0.1/admin")).code, "blocked_host");
    assert.equal((await expectBlocked("https://[::1]/admin")).code, "blocked_host");
  });

  it("rejects RFC1918 literal addresses", async () => {
    assert.equal((await expectBlocked("https://10.0.0.8/secret")).code, "blocked_host");
    assert.equal((await expectBlocked("https://192.168.0.20/secret")).code, "blocked_host");
    assert.equal((await expectBlocked("https://172.16.5.4/secret")).code, "blocked_host");
  });

  it("rejects link-local and cloud metadata addresses", async () => {
    assert.equal((await expectBlocked("https://169.254.1.1/latest")).code, "blocked_host");
    assert.equal((await expectBlocked("https://169.254.169.254/latest/meta-data")).code, "blocked_host");
    assert.equal((await expectBlocked("https://[fd00:ec2::254]/latest")).code, "blocked_host");
    assert.equal((await expectBlocked("https://metadata.google.internal/")).code, "blocked_host");
  });

  it("rejects hostnames whose DNS records resolve to private IPs", async () => {
    const error = await expectBlocked("https://shop.example/item", async () => ["10.0.0.9"]);
    assert.equal(error.code, "blocked_ip");
    const mixed = await expectBlocked("https://shop.example/item", async () => [
      "93.184.216.34",
      "192.168.1.10",
    ]);
    assert.equal(mixed.code, "blocked_ip");
    const metadata = await expectBlocked("https://shop.example/item", async () => ["169.254.169.254"]);
    assert.equal(metadata.code, "blocked_ip");
  });

  it("re-validates redirects and blocks a hop to a private IP", async () => {
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url === "https://shop.example/item") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://169.254.169.254/latest/meta-data" },
        });
      }
      return htmlResponse("<html>nope</html>");
    }) as typeof fetch;

    await assert.rejects(
      () =>
        safeFetchHtml("https://shop.example/item", {
          lookup: PUBLIC_LOOKUP,
          fetch: fetchImpl,
        }),
      (error: unknown) => {
        assert.ok(error instanceof SafeFetchError);
        assert.equal(error.code, "blocked_host");
        return true;
      },
    );
  });

  it("blocks a redirect whose hostname resolves privately", async () => {
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url === "https://shop.example/item") {
        return new Response(null, {
          status: 301,
          headers: { location: "https://internal.example/admin" },
        });
      }
      return htmlResponse("<html>nope</html>");
    }) as typeof fetch;

    await assert.rejects(
      () =>
        safeFetchHtml("https://shop.example/item", {
          lookup: async (hostname) => (hostname === "internal.example" ? ["127.0.0.1"] : ["93.184.216.34"]),
          fetch: fetchImpl,
        }),
      (error: unknown) => {
        assert.ok(error instanceof SafeFetchError);
        assert.equal(error.code, "blocked_ip");
        return true;
      },
    );
  });

  it("follows a public https redirect and returns HTML", async () => {
    const fetchImpl = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url === "https://shop.example/item") {
        return new Response(null, {
          status: 302,
          headers: { location: "https://cdn.example/item" },
        });
      }
      return htmlResponse("<html><title>Coat</title></html>");
    }) as typeof fetch;

    const result = await safeFetchHtml("https://shop.example/item", {
      lookup: PUBLIC_LOOKUP,
      fetch: fetchImpl,
    });
    assert.equal(result.url, "https://cdn.example/item");
    assert.match(result.html, /Coat/);
  });

  it("rejects non-HTML content types and oversized bodies", async () => {
    await assert.rejects(
      () =>
        safeFetchHtml("https://shop.example/item", {
          lookup: PUBLIC_LOOKUP,
          fetch: (async () =>
            new Response("{}", { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch,
        }),
      (error: unknown) => error instanceof SafeFetchError && error.code === "not_html",
    );

    await assert.rejects(
      () =>
        safeFetchHtml("https://shop.example/item", {
          lookup: PUBLIC_LOOKUP,
          maxBytes: 16,
          fetch: (async () => htmlResponse("<html>0123456789abcdef</html>")) as typeof fetch,
        }),
      (error: unknown) => error instanceof SafeFetchError && error.code === "too_large",
    );
  });
});

describe("assertPublicHttpsUrl", () => {
  it("accepts a public hostname after DNS", async () => {
    const url = await assertPublicHttpsUrl("https://shop.example/coat", PUBLIC_LOOKUP);
    assert.equal(url.hostname, "shop.example");
  });
});
