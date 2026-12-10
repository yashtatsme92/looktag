import { createApiClient, type TokenStore } from "./client";

const look = {
  id: "seed-sunday-coat",
  userId: "editorial",
  title: "Sunday Coat",
  caption: "Camel wool.",
  creator: "Maya Chen",
  imageSrc: "/looks/sunday-coat.webp",
  createdAt: 1,
  updatedAt: 1,
  tags: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function memoryStore(initial: string | null = null): TokenStore & { current: () => string | null } {
  let token = initial;
  return {
    current: () => token,
    async get() {
      return token;
    },
    async set(value) {
      token = value;
    },
  };
}

describe("api client", () => {
  it("parses a successful looks response", async () => {
    const fetchImpl = jest.fn(async () => jsonResponse([look]));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore(),
    });
    const looks = await client.listLooks();
    expect(looks).toEqual([look]);
    expect(fetchImpl).toHaveBeenCalledWith("https://thelooktag.com/api/v1/looks", expect.any(Object));
  });

  it("rejects a body that fails the shared schema", async () => {
    const fetchImpl = jest.fn(async () => jsonResponse({ looks: [] }));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com/",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("kept"),
    });
    await expect(client.listLooks()).rejects.toThrow("Unexpected response");
    expect(client).toBeTruthy();
  });

  it("clears the token on 401", async () => {
    const store = memoryStore("session-token");
    const fetchImpl = jest.fn(async () => jsonResponse({ error: "Unauthorized" }, 401));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: store,
    });
    await expect(client.me()).rejects.toMatchObject({ status: 401 });
    expect(store.current()).toBeNull();
  });

  it("sends Authorization Bearer when a token is stored", async () => {
    let authorization: string | null = null;
    const fetchImpl = jest.fn(async (_url: string, init?: RequestInit) => {
      authorization = new Headers(init?.headers).get("authorization");
      return jsonResponse({ user: { id: "u1", email: "a@b.co", emailVerified: true } });
    });
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("abc123"),
    });
    await client.me();
    expect(authorization).toBe("Bearer abc123");
  });

  it("omits Authorization when signed out", async () => {
    let authorization: string | null = "unset";
    const fetchImpl = jest.fn(async (_url: string, init?: RequestInit) => {
      authorization = new Headers(init?.headers).get("authorization");
      return jsonResponse([look]);
    });
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore(null),
    });
    await client.listLooks();
    expect(authorization).toBeNull();
  });

  it("reads the username gate from /api/v1/me", async () => {
    const fetchImpl = jest.fn(async () =>
      jsonResponse({ user: { id: "u1", email: "a@b.co", emailVerified: false }, username: null, needsUsername: true }),
    );
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("t"),
    });
    const me = await client.me();
    expect(me.needsUsername).toBe(true);
    expect(me.username).toBeNull();
  });

  it("posts the chosen username and surfaces a taken error", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ username: "nadia" }))
      .mockResolvedValueOnce(jsonResponse({ error: "That one's taken" }, 409));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("t"),
    });
    await expect(client.setUsername("nadia")).resolves.toEqual({ username: "nadia" });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://thelooktag.com/api/v1/me/username",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ username: "nadia" }) }),
    );
    await expect(client.setUsername("nadia")).rejects.toThrow("That one's taken");
  });
});
