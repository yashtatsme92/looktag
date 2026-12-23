import { useState } from "react";
import { SaveStatus } from "@/components/ds/save-status";
import { THEMES, type ThemeId } from "@/lib/design/themes";
import { type OptimisticPhase } from "@/lib/loading/optimistic";
import { useSettingsStore } from "@/lib/settings/store";
import { cn } from "@/lib/utils";
import { userMessage } from "@/lib/errors/user-message";

/** Live palette control moved off `/admin/look` onto Settings. */
export function PalettePicker() {
  const themeId = useSettingsStore((s) => s.themeId);
  const save = useSettingsStore((s) => s.save);
  const [picked, setPicked] = useState<ThemeId | null>(null);
  const [palettePhase, setPalettePhase] = useState<OptimisticPhase>("idle");
  const [paletteError, setPaletteError] = useState<string | null>(null);
  const shownTheme = picked ?? themeId;

  async function pickTheme(id: ThemeId) {
    setPicked(id);
    setPalettePhase("saving");
    setPaletteError(null);
    try {
      await save({ themeId: id });
      setPicked(null);
      setPalettePhase("saved");
      window.setTimeout(() => setPalettePhase("idle"), 1650);
    } catch (error) {
      setPicked(null);
      setPalettePhase("error");
      setPaletteError(userMessage(error, "Could not save palette."));
    }
  }

  return (
    <section className="ops-block" aria-labelledby="palette-title">
      <h2 className="ops-section" id="palette-title">
        Palette
      </h2>
      <p className="ops-lead">Ten monotone looks. The choice is stored with Settings and applied everywhere.</p>
      <div className="ops-palette-grid">
        {THEMES.map((theme) => {
          const selected = theme.id === shownTheme;
          return (
            <button
              key={theme.id}
              type="button"
              data-theme-id={theme.id}
              aria-pressed={selected}
              onClick={() => void pickTheme(theme.id)}
              className={cn("ops-palette-card", selected && "is-selected")}
              style={{ background: theme.ground, color: theme.ink }}
            >
              <span className="ops-palette-name">
                <span className="ops-palette-swatch" style={{ background: theme.ink }} aria-hidden />
                {theme.name}
              </span>
              <span className="ops-row-note">{theme.note}</span>
            </button>
          );
        })}
      </div>
      <SaveStatus phase={palettePhase} error={paletteError} />
    </section>
  );
}
