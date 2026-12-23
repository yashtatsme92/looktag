import { createServerFn } from "@tanstack/react-start";
import { adminMiddleware } from "@/lib/auth/middleware";
import type { ObservabilityConfig, SignalKind, TelemetrySignal } from "./model";
import { isValidSpanId, isValidTraceId, persistableOtlpHeaders, sanitizeAttributes } from "./model";
import { createTraceFilter, parseTraceFilter, type TraceFilter } from "./graph";
import {
  ensureTelemetrySink,
  ingestSignals,
  listTraceBundle,
  probeOtlp,
  publicConfig,
  readConfig,
  readStoredConfig,
  writeConfig,
} from "./store.server";

const HEADER_KEEP = "__keep__";

export const getObservability = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .handler(async () => {
  ensureTelemetrySink();
  const [config, stored] = await Promise.all([readConfig(), readStoredConfig()]);
  const bundle = await listTraceBundle();
  return { config: publicConfig(config, stored.otlpHeaders), ...bundle };
});

export const listObservabilitySignals = createServerFn({ method: "GET" })
  .middleware([adminMiddleware])
  .validator((input: { kind?: SignalKind }) => input)
  .handler(async ({ data }) => {
    ensureTelemetrySink();
    return listTraceBundle(data.kind);
  });

export const saveObservability = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator((input: Partial<ObservabilityConfig> & { otlpHeaders?: string; filters?: TraceFilter[] }) => input)
  .handler(async ({ data }) => {
    const patch: Partial<ObservabilityConfig> = { ...data };
    if (data.otlpHeaders === HEADER_KEEP) delete patch.otlpHeaders;
    else if (typeof data.otlpHeaders === "string") patch.otlpHeaders = persistableOtlpHeaders(data.otlpHeaders);
    if (data.filters) {
      patch.filters = data.filters.map(parseTraceFilter).filter((row): row is TraceFilter => Boolean(row));
    }
    const config = await writeConfig(patch);
    const stored = await readStoredConfig();
    return publicConfig(config, stored.otlpHeaders);
  });

export const saveObservabilityFilters = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .validator((input: { filters: TraceFilter[] }) => input)
  .handler(async ({ data }) => {
    const filters = data.filters.map((row) => createTraceFilter(row));
    const config = await writeConfig({ filters });
    const stored = await readStoredConfig();
    return publicConfig(config, stored.otlpHeaders);
  });

export const probeObservability = createServerFn({ method: "POST" })
  .middleware([adminMiddleware])
  .handler(async () => {
    const config = await readConfig();
    return probeOtlp(config);
  });

export const ingestClientSignals = createServerFn({ method: "POST" })
  .validator((input: { signals: unknown }) => input)
  .handler(async ({ data }) => {
    const [{ assertSameSiteRequest }, { requestClientIp }, { allowClientSignalIngest, ClientSignalIngestRateLimitError }] =
      await Promise.all([
        import("@/lib/auth/isolation.server"),
        import("@/lib/auth/request-client-ip.server"),
        import("./ingest-limit"),
      ]);
    assertSameSiteRequest();
    const clientIp = requestClientIp() ?? "direct";
    if (!allowClientSignalIngest(clientIp)) throw new ClientSignalIngestRateLimitError();
    ensureTelemetrySink();
    const signals = Array.isArray(data.signals)
      ? data.signals.map(asSignal).filter((row): row is TelemetrySignal => Boolean(row))
      : [];
    const accepted = await ingestSignals(signals.slice(0, 40));
    return { accepted };
  });

function asSignal(raw: unknown): TelemetrySignal | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (row.kind === "span") {
    if (
      typeof row.name !== "string" ||
      typeof row.traceId !== "string" ||
      !isValidTraceId(row.traceId) ||
      typeof row.spanId !== "string" ||
      !isValidSpanId(row.spanId) ||
      (typeof row.parentSpanId === "string" && !isValidSpanId(row.parentSpanId))
    ) {
      return null;
    }
    return {
      kind: "span",
      id: String(row.id || row.spanId).slice(0, 64),
      traceId: row.traceId.slice(0, 32),
      spanId: row.spanId.slice(0, 16),
      parentSpanId: typeof row.parentSpanId === "string" ? row.parentSpanId.slice(0, 16) : undefined,
      name: row.name.slice(0, 160),
      spanKind: row.spanKind === "CLIENT" || row.spanKind === "SERVER" ? row.spanKind : "INTERNAL",
      status: row.status === "ERROR" || row.status === "OK" ? row.status : "UNSET",
      statusMessage: typeof row.statusMessage === "string" ? row.statusMessage.slice(0, 280) : undefined,
      startTimeUnixNano: String(row.startTimeUnixNano || ""),
      endTimeUnixNano: String(row.endTimeUnixNano || ""),
      durationMs: typeof row.durationMs === "number" ? Math.max(0, Math.round(row.durationMs)) : 0,
      attributes: sanitizeAttributes(row.attributes as Record<string, unknown>),
      events: [],
    };
  }
  if (row.kind === "metric") {
    if (typeof row.name !== "string" || typeof row.value !== "number") return null;
    return {
      kind: "metric",
      id: String(row.id || row.name).slice(0, 64),
      name: row.name.slice(0, 160),
      type: row.type === "histogram" || row.type === "gauge" ? row.type : "counter",
      value: row.value,
      unit: typeof row.unit === "string" ? row.unit.slice(0, 24) : undefined,
      timeUnixNano: String(row.timeUnixNano || ""),
      attributes: sanitizeAttributes(row.attributes as Record<string, unknown>),
    };
  }
  if (row.kind === "log") {
    if (typeof row.body !== "string") return null;
    if (
      (typeof row.traceId === "string" && !isValidTraceId(row.traceId)) ||
      (typeof row.spanId === "string" && !isValidSpanId(row.spanId)) ||
      (typeof row.traceId === "string") !== (typeof row.spanId === "string")
    ) {
      return null;
    }
    return {
      kind: "log",
      id: String(row.id || "log").slice(0, 64),
      severity: row.severity === "DEBUG" || row.severity === "WARN" || row.severity === "ERROR" ? row.severity : "INFO",
      body: row.body.slice(0, 500),
      timeUnixNano: String(row.timeUnixNano || ""),
      traceId: typeof row.traceId === "string" ? row.traceId.slice(0, 32) : undefined,
      spanId: typeof row.spanId === "string" ? row.spanId.slice(0, 16) : undefined,
      attributes: sanitizeAttributes(row.attributes as Record<string, unknown>),
    };
  }
  return null;
}

export const HEADER_KEEP_VALUE = HEADER_KEEP;
