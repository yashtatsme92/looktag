import { getRouteApi } from "@tanstack/react-router";
import { useSettingsStore } from "@/lib/settings/store";

const rootRouteApi = getRouteApi("__root__");

/**
 * Houses nav visibility. After settings hydrate, the store wins so an admin
 * toggle updates the chrome. Before that, the server-rendered boot flag keeps
 * SSR HTML and the first client render in agreement.
 */
export function useHousesNavOn(): boolean {
  const labelsEnabled = useSettingsStore((s) => s.labelsEnabled);
  const hydrated = useSettingsStore((s) => s.hydrated);
  const boot = rootRouteApi.useRouteContext({ select: (ctx) => ctx.labelsEnabled });
  if (hydrated) return labelsEnabled;
  if (boot === false || boot === true) return boot;
  return labelsEnabled;
}
