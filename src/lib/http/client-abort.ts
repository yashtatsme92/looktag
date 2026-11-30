const settled = new WeakSet<object>();

export function isClientAbort(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: unknown; name?: unknown; message?: unknown };
  const code = typeof err.code === "string" ? err.code.toUpperCase() : "";
  if (code === "ECONNRESET" || code === "EPIPE" || code === "ECONNABORTED") return true;
  if (err.name === "AbortError") return true;
  const message = typeof err.message === "string" ? err.message.toLowerCase() : "";
  return message.includes("aborted") || message.includes("econnreset");
}

/** Log a client disconnect as a handled 499. Other errors are left to the caller. */
export function settleRequestError(error: unknown): { handled: true; status: 499 } | { handled: false } {
  if (!isClientAbort(error)) return { handled: false };
  if (typeof error === "object" && error && settled.has(error)) return { handled: true, status: 499 };
  if (typeof error === "object" && error) settled.add(error);
  console.info("[http] client aborted 499");
  return { handled: true, status: 499 };
}
