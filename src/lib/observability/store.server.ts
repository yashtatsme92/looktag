import { getSql } from "@/lib/db";
import { captureException } from "@/lib/providers/errors";
import { postOtlp, resolveTelemetryProvider } from "@/lib/providers/telemetry";
import type {
  ObservabilityConfig,
  PublicSignal,
  SignalKind,
  TelemetrySignal,
  TelemetrySummary,
} from "./model";
import {
  DEFAULT_CONFIG,
  clampSampleRatio,
  mergeConfig,
  nanoToMs,
  otlpAuthConfigured,
  parseOtlpHeaders,
  persistableOtlpHeaders,
  publicOtlpHeaders,
  resolveOtlpUrls,
  shouldSample,
} from "./model";
import {
  buildOperationGraph,
  buildTraceGraphs,
  filtersExtras,
  parseFiltersJson,
  type OperationGraph,
  type TraceFilter,
  type TraceGraph,
} from "./graph";
import { encodeOtlpLogs, encodeOtlpMetrics, encodeOtlpTraces, encodeProbe } from "./otlp";
import { currentLastExport, noteExportResults } from "./export-state";
import { setTelemetrySink } from "./runtime";

const SETTINGS_ID = "default";
const MAX_SIGNALS = 400;

type SettingsRow = {
  id: string;
  enabled: boolean;
  traces_enabled: boolean;
  metrics_enabled: boolean;
  logs_enabled: boolean;
  service_name: string;
  otlp_endpoint: string;
  otlp_headers: string;
  sample_ratio: number;
  extras_json: string | null;
  updated_at: number;
};

type SignalRow = {
  id: string;
  kind: string;
  name: string;
  status: string;
  trace_id: string | null;
  span_id: string | null;
  parent_span_id: string | null;
  duration_ms: number | null;
  start_time: number;
  attributes_json: string;
  payload_json: string;
  created_at: number;
};

let sinkReady = false;

export function ensureTelemetrySink() {
  if (sinkReady) return;
  sinkReady = true;
  setTelemetrySink(async (signals) => {
    await ingestSignals(signals);
  });
}

function parseExtrasRecord(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return { ...(parsed as Record<string, unknown>) };
  } catch {
    return {};
  }
}

function mergeExtrasJson(raw: unknown, filters: TraceFilter[]): string {
  return JSON.stringify({
    ...parseExtrasRecord(raw),
    ...filtersExtras(filters),
  });
}

function rowToStoredConfig(row: SettingsRow | undefined): ObservabilityConfig {
  if (!row) return mergeConfig(null, {});
  return mergeConfig(
    {
      enabled: Boolean(row.enabled),
      tracesEnabled: Boolean(row.traces_enabled),
      metricsEnabled: Boolean(row.metrics_enabled),
      logsEnabled: Boolean(row.logs_enabled),
      serviceName: row.service_name,
      otlpEndpoint: row.otlp_endpoint,
      otlpHeaders: persistableOtlpHeaders(row.otlp_headers),
      sampleRatio: clampSampleRatio(Number(row.sample_ratio)),
      filters: parseFiltersJson(row.extras_json),
    },
    {},
  );
}

function rowToConfig(row: SettingsRow | undefined): ObservabilityConfig {
  if (!row) return mergeConfig(null);
  return mergeConfig({
    enabled: Boolean(row.enabled),
    tracesEnabled: Boolean(row.traces_enabled),
    metricsEnabled: Boolean(row.metrics_enabled),
    logsEnabled: Boolean(row.logs_enabled),
    serviceName: row.service_name,
    otlpEndpoint: row.otlp_endpoint,
    otlpHeaders: persistableOtlpHeaders(row.otlp_headers),
    sampleRatio: clampSampleRatio(Number(row.sample_ratio)),
    filters: parseFiltersJson(row.extras_json),
  });
}

async function readSettingsRow(): Promise<SettingsRow | undefined> {
  const sql = await getSql();
  const rows = await sql<SettingsRow>`
    select id, enabled, traces_enabled, metrics_enabled, logs_enabled,
           service_name, otlp_endpoint, otlp_headers, sample_ratio, extras_json, updated_at
    from observability_settings
    where id = ${SETTINGS_ID}
    limit 1
  `;
  const row = rows[0];
  if (!row) return undefined;
  const cleaned = persistableOtlpHeaders(row.otlp_headers);
  if (cleaned !== row.otlp_headers) {
    await sql`
      update observability_settings
      set otlp_headers = ${cleaned}
      where id = ${SETTINGS_ID}
    `;
    row.otlp_headers = cleaned;
  }
  return row;
}

export async function readStoredConfig(): Promise<ObservabilityConfig> {
  return rowToStoredConfig(await readSettingsRow());
}

export async function readConfig(): Promise<ObservabilityConfig> {
  return rowToConfig(await readSettingsRow());
}

export async function writeConfig(patch: Partial<ObservabilityConfig>): Promise<ObservabilityConfig> {
  const stored = rowToStoredConfig(await readSettingsRow());
  const current = mergeConfig({
    enabled: stored.enabled,
    tracesEnabled: stored.tracesEnabled,
    metricsEnabled: stored.metricsEnabled,
    logsEnabled: stored.logsEnabled,
    serviceName: stored.serviceName,
    otlpEndpoint: stored.otlpEndpoint,
    otlpHeaders: stored.otlpHeaders,
    sampleRatio: stored.sampleRatio,
    filters: stored.filters,
  });
  const next: ObservabilityConfig = {
    enabled: patch.enabled ?? current.enabled,
    tracesEnabled: patch.tracesEnabled ?? current.tracesEnabled,
    metricsEnabled: patch.metricsEnabled ?? current.metricsEnabled,
    logsEnabled: patch.logsEnabled ?? current.logsEnabled,
    serviceName: (patch.serviceName ?? current.serviceName).trim() || "looktag",
    otlpEndpoint: (patch.otlpEndpoint ?? current.otlpEndpoint).trim(),
    otlpHeaders: persistableOtlpHeaders(
      patch.otlpHeaders === undefined ? stored.otlpHeaders : patch.otlpHeaders,
    ),
    sampleRatio: clampSampleRatio(patch.sampleRatio ?? current.sampleRatio),
    filters: patch.filters ?? current.filters,
  };
  const sql = await getSql();
  const now = Date.now();
  const extrasRows = await sql<{ extras_json: string | null }>`
    select extras_json from observability_settings where id = ${SETTINGS_ID} limit 1
  `;
  const extras = mergeExtrasJson(extrasRows[0]?.extras_json, next.filters);
  await sql`
    insert into observability_settings (
      id, enabled, traces_enabled, metrics_enabled, logs_enabled,
      service_name, otlp_endpoint, otlp_headers, sample_ratio, extras_json, updated_at
    ) values (
      ${SETTINGS_ID}, ${next.enabled}, ${next.tracesEnabled}, ${next.metricsEnabled}, ${next.logsEnabled},
      ${next.serviceName}, ${next.otlpEndpoint}, ${next.otlpHeaders}, ${next.sampleRatio}, ${extras}, ${now}
    )
    on conflict (id) do update set
      enabled = excluded.enabled,
      traces_enabled = excluded.traces_enabled,
      metrics_enabled = excluded.metrics_enabled,
      logs_enabled = excluded.logs_enabled,
      service_name = excluded.service_name,
      otlp_endpoint = excluded.otlp_endpoint,
      otlp_headers = excluded.otlp_headers,
      sample_ratio = excluded.sample_ratio,
      extras_json = excluded.extras_json,
      updated_at = excluded.updated_at
  `;
  return readConfig();
}

function allows(config: ObservabilityConfig, signal: TelemetrySignal): boolean {
  if (!config.enabled) return false;
  if (signal.kind === "span") {
    if (!config.tracesEnabled) return false;
    return shouldSample(config.sampleRatio, signal.status === "ERROR");
  }
  if (signal.kind === "metric") return config.metricsEnabled;
  return config.logsEnabled;
}

export async function ingestSignals(signals: TelemetrySignal[]): Promise<number> {
  if (signals.length === 0) return 0;
  const config = await readConfig();
  const accepted = signals.filter((signal) => allows(config, signal)).slice(0, 60);
  if (accepted.length === 0) return 0;
  const sql = await getSql();
  for (const signal of accepted) {
    const startTime = startMs(signal);
    const parentSpanId = signal.kind === "span" ? signal.parentSpanId ?? null : null;
    await sql`
      insert into telemetry_signals (
        id, kind, name, status, trace_id, span_id, parent_span_id, duration_ms, start_time, attributes_json, payload_json, created_at
      ) values (
        ${signal.id},
        ${signal.kind},
        ${signalName(signal)},
        ${signal.kind === "span" ? signal.status : signal.kind === "log" ? signal.severity : ""},
        ${"traceId" in signal ? signal.traceId ?? null : null},
        ${"spanId" in signal ? signal.spanId ?? null : null},
        ${parentSpanId},
        ${signal.kind === "span" ? signal.durationMs : null},
        ${startTime},
        ${JSON.stringify(signal.attributes ?? {})},
        ${JSON.stringify(signal)},
        ${Date.now()}
      )
      on conflict (id) do nothing
    `;
  }
  await sql`
    delete from telemetry_signals
    where id in (
      select id from telemetry_signals
      order by created_at desc
      offset ${MAX_SIGNALS}
    )
  `;
  void exportSignals(accepted, config);
  return accepted.length;
}

function signalName(signal: TelemetrySignal): string {
  if (signal.kind === "log") return signal.body.slice(0, 120) || "log";
  return signal.name;
}

function startMs(signal: TelemetrySignal): number {
  if (signal.kind === "span") return nanoToMs(signal.startTimeUnixNano);
  if (signal.kind === "metric") return nanoToMs(signal.timeUnixNano);
  return nanoToMs(signal.timeUnixNano);
}

async function exportSignals(signals: TelemetrySignal[], config: ObservabilityConfig) {
  if (resolveTelemetryProvider() === "none") return;
  const urls = resolveOtlpUrls(config.otlpEndpoint);
  if (!urls) return;
  const headers = {
    "content-type": "application/json",
    ...parseOtlpHeaders(config.otlpHeaders),
  };
  const spans = signals.filter((s): s is Extract<TelemetrySignal, { kind: "span" }> => s.kind === "span");
  const metrics = signals.filter((s): s is Extract<TelemetrySignal, { kind: "metric" }> => s.kind === "metric");
  const logs = signals.filter((s): s is Extract<TelemetrySignal, { kind: "log" }> => s.kind === "log");
  const posts: Array<Promise<boolean>> = [];
  if (spans.length) posts.push(postOtlpPayload(urls.traces, headers, encodeOtlpTraces(spans, config.serviceName)));
  if (metrics.length) posts.push(postOtlpPayload(urls.metrics, headers, encodeOtlpMetrics(metrics, config.serviceName)));
  if (logs.length) posts.push(postOtlpPayload(urls.logs, headers, encodeOtlpLogs(logs, config.serviceName)));
  if (!posts.length) return;
  const results = await Promise.all(posts);
  noteExportResults(results);
}

async function postOtlpPayload(url: string, headers: Record<string, string>, body: unknown): Promise<boolean> {
  try {
    const response = await postOtlp(url, headers, body);
    if (response.ok) return true;
    captureException(new Error(`[telemetry] collector status ${response.status}`), {
      where: "[telemetry] collector unreachable",
    });
    return false;
  } catch (error) {
    captureException(error, { where: "[telemetry] collector unreachable" });
    return false;
  }
}

export async function listSignals(kind?: SignalKind): Promise<PublicSignal[]> {
  const sql = await getSql();
  const rows = kind
    ? await sql<SignalRow>`
        select id, kind, name, status, trace_id, span_id, parent_span_id, duration_ms, start_time, attributes_json, payload_json, created_at
        from telemetry_signals
        where kind = ${kind}
        order by created_at desc
        limit 200
      `
    : await sql<SignalRow>`
        select id, kind, name, status, trace_id, span_id, parent_span_id, duration_ms, start_time, attributes_json, payload_json, created_at
        from telemetry_signals
        order by created_at desc
        limit 200
      `;
  return rows.map(toPublic);
}

function payloadOf(row: SignalRow): Record<string, unknown> {
  try {
    const parsed = JSON.parse(row.payload_json) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function toPublic(row: SignalRow): PublicSignal {
  let attributes: Record<string, string | number | boolean> = {};
  try {
    const parsed = JSON.parse(row.attributes_json) as Record<string, unknown>;
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        attributes[key] = value;
      }
    }
  } catch {
    attributes = {};
  }
  const payload = payloadOf(row);
  const parent =
    row.parent_span_id ||
    (typeof payload.parentSpanId === "string" ? payload.parentSpanId : null);
  const spanKind = typeof payload.spanKind === "string" ? payload.spanKind : null;
  return {
    id: row.id,
    kind: row.kind as SignalKind,
    name: row.name,
    status: row.status,
    traceId: row.trace_id,
    spanId: row.span_id,
    parentSpanId: parent,
    spanKind,
    durationMs: row.duration_ms,
    startTime: Number(row.start_time),
    attributes,
  };
}

export async function summarizeSignals(): Promise<TelemetrySummary> {
  const sql = await getSql();
  const rows = await sql<{
    kind: string;
    status: string;
    duration_ms: number | null;
    trace_id: string | null;
  }>`
    select kind, status, duration_ms, trace_id from telemetry_signals
    order by created_at desc
    limit 400
  `;
  const durations = rows
    .filter((row) => row.kind === "span" && typeof row.duration_ms === "number")
    .map((row) => Number(row.duration_ms))
    .sort((a, b) => a - b);
  const p95 = durations.length ? durations[Math.min(durations.length - 1, Math.floor(durations.length * 0.95))] : 0;
  const traces = new Set(
    rows.filter((row) => row.kind === "span" && row.trace_id).map((row) => row.trace_id as string),
  );
  return {
    spans: rows.filter((row) => row.kind === "span").length,
    errors: rows.filter((row) => row.kind === "span" && row.status === "ERROR").length,
    metrics: rows.filter((row) => row.kind === "metric").length,
    logs: rows.filter((row) => row.kind === "log").length,
    traces: traces.size,
    p95Ms: p95,
    lastExport: currentLastExport(),
  };
}

export async function listTraceBundle(kind?: SignalKind): Promise<{
  signals: PublicSignal[];
  graphs: TraceGraph[];
  operations: OperationGraph;
  summary: TelemetrySummary;
}> {
  const [signals, summary] = await Promise.all([listSignals(kind), summarizeSignals()]);
  const graphs = buildTraceGraphs(signals);
  return {
    signals,
    graphs,
    operations: buildOperationGraph(graphs),
    summary,
  };
}

export async function probeOtlp(config: ObservabilityConfig): Promise<{ ok: boolean; status: number; message: string }> {
  const urls = resolveOtlpUrls(config.otlpEndpoint);
  if (!urls) return { ok: false, status: 0, message: "Add an OTLP HTTP base URL first." };
  try {
    const response = await postOtlp(urls.traces, {
      "content-type": "application/json",
      ...parseOtlpHeaders(config.otlpHeaders),
    }, encodeProbe(config));
    const message = response.ok
      ? `Collector accepted the probe (${response.status}).`
      : `Collector returned ${response.status}.`;
    return { ok: response.ok, status: response.status, message };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      message: error instanceof Error ? error.message : "Could not reach the collector.",
    };
  }
}

export function publicConfig(config: ObservabilityConfig, storedHeaders = config.otlpHeaders) {
  const headers = publicOtlpHeaders(storedHeaders);
  return {
    ...config,
    otlpHeaders: headers,
    hasHeaders: Boolean(headers.trim()),
    headersMasked: headers,
    authConfigured: otlpAuthConfigured(),
    destination: resolveOtlpUrls(config.otlpEndpoint),
    filters: config.filters,
  };
}

export const emptyConfig = DEFAULT_CONFIG;
