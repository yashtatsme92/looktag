import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openMemoryPglite } from "../providers/db/pglite.ts";
import {
  configFromEnv,
  isSensitiveOtlpHeader,
  mergeConfig,
  otlpAuthConfigured,
  persistableOtlpHeaders,
  publicOtlpHeaders,
  resolveEnvOtlpHeaders,
  resolveOtlpExportHeaders,
  stripSensitiveOtlpHeaders,
} from "./model.ts";

describe("OTLP header redaction", () => {
  it("treats Authorization, API keys, and bearer/basic values as sensitive", () => {
    assert.equal(isSensitiveOtlpHeader("Authorization", "Bearer secret"), true);
    assert.equal(isSensitiveOtlpHeader("x-api-key", "abc"), true);
    assert.equal(isSensitiveOtlpHeader("api-key", "abc"), true);
    assert.equal(isSensitiveOtlpHeader("X-Scope", "Bearer leaked"), true);
    assert.equal(isSensitiveOtlpHeader("X-Scope", "looktag"), false);
  });

  it("strips secret values and keeps non-secret headers", () => {
    const raw = "Authorization=Bearer super-secret-token, X-Scope=looktag, x-api-key=abc123";
    const stripped = stripSensitiveOtlpHeaders(raw);
    assert.equal(stripped, "X-Scope=looktag");
    assert.equal(stripped.includes("super-secret-token"), false);
    assert.equal(stripped.includes("abc123"), false);
    assert.equal(publicOtlpHeaders(raw).includes("super-secret-token"), false);
  });

  it("strips secrets from JSON header maps", () => {
    const stripped = persistableOtlpHeaders(
      '{"Authorization":"Basic abc123","X-Tenant":"atelier"}',
    );
    assert.equal(stripped, "X-Tenant=atelier");
  });
});

describe("OTLP header save stripping", () => {
  it("drops auth headers that an admin form might still submit", () => {
    const saved = persistableOtlpHeaders("Authorization=Bearer pasted, X-Scope=looktag");
    assert.equal(saved, "X-Scope=looktag");
    assert.equal(saved.includes("pasted"), false);
  });

  it("clears persisted auth headers in observability_settings without dropping non-secret keys", async () => {
    const db = await openMemoryPglite();
    try {
      await db.exec(await readFile("migrations/0003_observability.sql", "utf8"));
      await db.query(
        `insert into observability_settings (
           id, enabled, traces_enabled, metrics_enabled, logs_enabled,
           service_name, otlp_endpoint, otlp_headers, sample_ratio, updated_at
         ) values (
           'default', true, true, true, true,
           'looktag', 'https://otlp.example.com', $1, 1, 1
         )`,
        ["Authorization=Bearer stored-secret, X-Scope=looktag"],
      );
      const before = await db.query<{ otlp_headers: string }>(
        "select otlp_headers from observability_settings where id = 'default'",
      );
      const cleaned = persistableOtlpHeaders(before.rows[0]?.otlp_headers ?? "");
      await db.query("update observability_settings set otlp_headers = $1 where id = 'default'", [cleaned]);
      const after = await db.query<{ otlp_headers: string }>(
        "select otlp_headers from observability_settings where id = 'default'",
      );
      assert.equal(after.rows[0]?.otlp_headers, "X-Scope=looktag");
      assert.equal(after.rows[0]?.otlp_headers.includes("stored-secret"), false);
    } finally {
      await db.close();
    }
  });
});

describe("env-based OTLP header resolution", () => {
  it("reads Authorization from OTEL_EXPORTER_OTLP_HEADERS", () => {
    const headers = resolveEnvOtlpHeaders({
      OTEL_EXPORTER_OTLP_HEADERS: "Authorization=Bearer from-env, X-Scope=env",
    });
    assert.equal(headers, "Authorization=Bearer from-env, X-Scope=env");
    assert.equal(otlpAuthConfigured({ OTEL_EXPORTER_OTLP_HEADERS: "Authorization=Bearer from-env" }), true);
    assert.equal(otlpAuthConfigured({ OTEL_EXPORTER_OTLP_HEADERS: "X-Scope=env" }), false);
  });

  it("reads a dedicated OTEL_EXPORTER_OTLP_AUTHORIZATION value", () => {
    const headers = resolveEnvOtlpHeaders({
      OTEL_EXPORTER_OTLP_AUTHORIZATION: "Bearer dedicated",
    });
    assert.equal(headers, "Authorization=Bearer dedicated");
    const fromEnv = configFromEnv({
      OTEL_EXPORTER_OTLP_AUTHORIZATION: "Bearer dedicated",
    });
    assert.equal(fromEnv.otlpHeaders, "Authorization=Bearer dedicated");
  });

  it("exports env auth headers together with stored non-secret headers", () => {
    const resolved = resolveOtlpExportHeaders(
      "Authorization=Bearer stored-secret, X-Scope=looktag",
      "Authorization=Bearer from-env",
    );
    assert.equal(resolved, "X-Scope=looktag, Authorization=Bearer from-env");
    assert.equal(resolved.includes("stored-secret"), false);

    const merged = mergeConfig(
      { otlpHeaders: "Authorization=Bearer stored-secret, X-Scope=looktag" },
      { otlpHeaders: "Authorization=Bearer from-env" },
    );
    assert.equal(merged.otlpHeaders, "X-Scope=looktag, Authorization=Bearer from-env");
  });

  it("does not keep stored Authorization when env auth is unset", () => {
    const merged = mergeConfig({ otlpHeaders: "Authorization=Bearer stored-secret, X-Scope=looktag" }, {});
    assert.equal(merged.otlpHeaders, "X-Scope=looktag");
  });
});
