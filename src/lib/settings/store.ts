import { memoPromise } from "@/lib/loading/memo-promise";
import { create } from "zustand";
import { getAppSettings, saveAppSettings } from "./api";
import { DEFAULT_SETTINGS, NO_PROVIDERS, type AppSettings, type ProviderAvailability } from "./model";
import { readStoredTheme } from "../design/themes";
import { readStoredSplash } from "../pwa/splash";
import { readHousesFromDocument, syncHousesAttribute } from "./houses-chrome";

type SettingsState = AppSettings & {
  /** What the server can offer for each social method (from getAppSettings). */
  providers: ProviderAvailability;
  hydrated: boolean;
  hydrate: () => void;
  save: (patch: Partial<AppSettings>) => Promise<AppSettings>;
};

function clientChromeSeed(): Partial<AppSettings> {
  if (typeof document === "undefined") return {};
  const seed: Partial<AppSettings> = {
    themeId: readStoredTheme(),
    splashId: readStoredSplash(),
  };
  if (readHousesFromDocument() === false) seed.labelsEnabled = false;
  return seed;
}

export const useSettingsStore = create<SettingsState>((set, get) => {
  let load = 0;
  let writes: Promise<unknown> = Promise.resolve();
  return {
    ...DEFAULT_SETTINGS,
    ...clientChromeSeed(),
    providers: NO_PROVIDERS,
    hydrated: false,
    hydrate: () => {
      if (get().hydrated) return;
      const id = ++load;
      const failSafe =
        typeof window === "undefined"
          ? undefined
          : window.setTimeout(() => {
              if (!get().hydrated) set({ hydrated: true });
            }, 2500);
      void memoPromise("settings", () => getAppSettings())
        .then((settings) => {
          if (failSafe) window.clearTimeout(failSafe);
          if (id !== load) return;
          set({ ...settings, hydrated: true });
          syncHousesAttribute(settings.labelsEnabled);
        })
        .catch(() => {
          if (failSafe) window.clearTimeout(failSafe);
          if (id !== load) return;
          set({ hydrated: true });
        });
    },
    save: (patch) => {
      load += 1;
      set((state) => ({ ...state, ...patch }));
      if (typeof patch.labelsEnabled === "boolean") syncHousesAttribute(patch.labelsEnabled);
      const run = async () => {
        const saved = await saveAppSettings({ data: patch });
        set({ ...saved, hydrated: true });
        syncHousesAttribute(saved.labelsEnabled);
        return saved;
      };
      const next = writes.then(run, run);
      writes = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
  };
});
