import { useRouteContext } from "@tanstack/react-router";
import { useSettingsStore } from "@/lib/settings/store";

/**
 * Before settings hydrate, follow the root chrome flag (SSR and the first
 * client render). After hydrate, the store wins so a save updates the nav.
 * Never writes the module store; the server must not stamp it per request.
 */
export function useHousesNavOn(): boolean {
  const fromRoute = useRouteContext({ from: "__root__" }).labelsEnabled;
  const fromStore = useSettingsStore((s) => s.labelsEnabled);
  const hydrated = useSettingsStore((s) => s.hydrated);
  if (!hydrated && typeof fromRoute === "boolean") return fromRoute;
  return fromStore;
}
