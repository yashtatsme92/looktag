import { useState } from "react";
import { Switch } from "@/components/ui/switch";
import { couldNot } from "@/lib/errors/copy";
import { userMessage } from "@/lib/errors/user-message";
import { FEATURE_FLAGS, flagStatus } from "@/lib/settings/flags";
import { useSettingsStore } from "@/lib/settings/store";

/** Admin feature-flag switches. Lives on Settings after the hub cleanup. */
export function FeatureFlagsSection() {
  const settings = useSettingsStore((s) => s);
  const save = useSettingsStore((s) => s.save);
  const [flagState, setFlagState] = useState<Record<string, "saving" | "saved" | "error">>({});
  const [flagOverride, setFlagOverride] = useState<Record<string, boolean>>({});
  const [flagError, setFlagError] = useState<string | null>(null);

  async function toggleFlag(key: (typeof FEATURE_FLAGS)[number]["key"], next: boolean) {
    setFlagOverride((state) => ({ ...state, [key]: next }));
    setFlagState((state) => ({ ...state, [key]: "saving" }));
    setFlagError(null);
    try {
      await save({ [key]: next });
      setFlagState((state) => ({ ...state, [key]: "saved" }));
      window.setTimeout(() => {
        setFlagState((state) => {
          if (state[key] !== "saved") return state;
          const nextState = { ...state };
          delete nextState[key];
          return nextState;
        });
      }, 1650);
    } catch (error) {
      setFlagOverride((state) => {
        const nextState = { ...state };
        delete nextState[key];
        return nextState;
      });
      setFlagState((state) => ({ ...state, [key]: "error" }));
      setFlagError(userMessage(error, "Could not save."));
    }
  }

  return (
    <section className="ops-block" aria-labelledby="feature-flags-title" data-testid="feature-flags">
      <h2 className="ops-section" id="feature-flags-title">
        Feature flags
      </h2>
      <p className="ops-lead">Turn experimental or optional features on or off. Changes apply to all shoppers.</p>
      <div className="flag-list">
        {FEATURE_FLAGS.map((flag) => {
          const on = flag.key in flagOverride ? flagOverride[flag.key] : Boolean(settings[flag.key]);
          const state = flagState[flag.key];
          return (
            <article className="flag-row" key={flag.key} data-testid={`flag-${flag.key}`}>
              <div className="flag-row-copy">
                <span className="flag-row-name">{flag.label}</span>
                <span className="flag-row-helper">{flag.helper}</span>
                <span className="flag-row-meta">
                  <span className="flag-pill">{flag.scope}</span>
                  <span className="flag-row-state" aria-live="polite">
                    {state === "saving"
                      ? "Saving…"
                      : state === "saved"
                        ? "Saved"
                        : state === "error"
                          ? flagError || couldNot("save")
                          : flagStatus(on, flag)}
                  </span>
                </span>
              </div>
              <Switch checked={on} aria-label={flag.label} onCheckedChange={(next) => void toggleFlag(flag.key, next)} />
            </article>
          );
        })}
      </div>
    </section>
  );
}
