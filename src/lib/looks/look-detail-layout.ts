import type { ChromeLayout } from "../pwa/layout.ts";

/** Desktop look detail keeps the split shop panel. Phone and tablet share the photo plate. */
export function lookDetailUsesSplit(chrome: ChromeLayout): boolean {
  return chrome === "desktop";
}
