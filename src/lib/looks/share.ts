import { recordMetric } from "../observability/runtime.ts";
import { chromeFromWidth } from "../pwa/layout.ts";
import { publicUrl } from "../site/public-url.ts";

export type ShareKind = "look" | "house" | "collection" | "creator";

export type SharePayload = {
  title: string;
  text?: string;
  url: string;
  kind?: ShareKind;
};

/** Canonical look permalink: `/looks/$id` with no lane or search state. */
export function lookShareUrl(lookId: string): string {
  return publicUrl(`/looks/${lookId}`);
}

/** Phone and tablet (below 1024) use the Share sheet. Wide landscape keeps the popover. */
export function shareUsesSheet(width: number, nativeApp = false): boolean {
  return chromeFromWidth(width, nativeApp) !== "desktop";
}

export function canNativeShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

async function writeClipboard(url: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    try {
      const field = document.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.left = "-9999px";
      document.body.appendChild(field);
      field.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(field);
      return ok;
    } catch {
      return false;
    }
  }
}

function recordShare(result: "shared" | "copied" | "shown", kind?: ShareKind) {
  recordMetric("looktag.share", 1, {
    type: "counter",
    attributes: {
      "looktag.share.result": result,
      "looktag.share.kind": kind ?? "look",
    },
  });
}

/** Copy the canonical URL. Does not open the native share sheet. */
export async function copyShareUrl(url: string, kind?: ShareKind): Promise<"copied" | "shown"> {
  const result = (await writeClipboard(url)) ? "copied" : "shown";
  recordShare(result, kind);
  return result;
}

/** Native share only. Callers show this row only when `canNativeShare()` is true. */
export async function nativeShare(input: SharePayload): Promise<"shared" | "aborted" | "unavailable"> {
  if (!canNativeShare()) return "unavailable";
  try {
    await navigator.share({
      title: input.title,
      text: input.text,
      url: input.url,
    });
    recordShare("shared", input.kind);
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "aborted";
    return "unavailable";
  }
}

export async function shareOrCopy(input: SharePayload): Promise<"shared" | "copied" | "shown"> {
  let result: "shared" | "copied" | "shown" = "shown";
  let aborted = false;

  if (canNativeShare()) {
    try {
      await navigator.share({
        title: input.title,
        text: input.text,
        url: input.url,
      });
      result = "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        aborted = true;
      }
    }
  }

  if (result !== "shared" && !aborted) {
    result = (await writeClipboard(input.url)) ? "copied" : "shown";
  }

  recordShare(result, input.kind);
  return result;
}

export function canShareStoryFile(file: File): boolean {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/** System share of the PNG. `AbortError` stays on the preview. */
export async function shareStoryFile(file: File): Promise<"shared" | "aborted" | "unavailable"> {
  if (!canShareStoryFile(file) || typeof navigator.share !== "function") return "unavailable";
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "aborted";
    return "unavailable";
  }
}

export function downloadStoryFile(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** iOS Safari often ignores `<a download>` and opens the image instead. */
export function iosPressHoldSave(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}
