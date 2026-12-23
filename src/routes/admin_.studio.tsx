import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { AdminDisclosure } from "@/components/admin/admin-disclosure";
import { AdminGate } from "@/components/admin/admin-gate";
import { FeatureFlagsSection } from "@/components/admin/feature-flags-section";
import { FooterLinksSection } from "@/components/admin/footer-links-section";
import { PalettePicker } from "@/components/admin/palette-picker";
import { SaveStatus } from "@/components/ds/save-status";
import { AppShell } from "@/components/layout/app-shell";
import { BootArtwork } from "@/components/layout/boot-splash";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { replayBootSplash } from "@/lib/pwa/boot";
import { SPLASH_OPTIONS, parseSplashId, writeStoredSplash } from "@/lib/pwa/splash";
import { providerConfigured, type ProviderAvailability, type SocialMethod } from "@/lib/settings/model";
import { useLooksStore } from "@/lib/looks/store";
import type { OptimisticPhase } from "@/lib/loading/optimistic";
import { hasSignupMethod, withSignupPatch, type AppSettings } from "@/lib/settings/model";
import { useSettingsStore } from "@/lib/settings/store";
import { cn } from "@/lib/utils";
import { userMessage } from "@/lib/errors/user-message";

export const Route = createFileRoute("/admin_/studio")({ component: StudioAdminPage });

function StudioAdminPage() {
  return (
    <AdminGate>
      <StudioAdmin />
    </AdminGate>
  );
}

function StudioAdmin() {
  const settings = useSettingsStore();
  const refreshLooks = useLooksStore((s) => s.refresh);
  const [savePhase, setSavePhase] = useState<OptimisticPhase>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingSettings, setPendingSettings] = useState<Partial<AppSettings> | null>(null);

  useEffect(() => {
    settings.hydrate();
  }, [settings.hydrate]);

  async function patch(next: Partial<AppSettings>) {
    const changes = next;
    const merged = withSignupPatch(settings, changes);
    if (!hasSignupMethod(merged, settings.providers)) {
      toast.error("Leave at least one sign-up method on.");
      return;
    }
    setPendingSettings(changes);
    setSavePhase("saving");
    setSaveError(null);
    try {
      const saved = await settings.save(changes);
      if (typeof changes.labelsEnabled === "boolean") refreshLooks();
      setPendingSettings(null);
      setSavePhase("saved");
      window.setTimeout(() => setSavePhase("idle"), 1650);
      return saved;
    } catch (error) {
      setPendingSettings(null);
      setSavePhase("error");
      setSaveError(userMessage(error, "Could not save."));
    }
  }

  return (
    <AppShell title="Settings" backTo="/admin">
      <div className="ops-stage" data-hydrated={settings.hydrated ? "true" : "false"}>
        <h1 className="ops-title">Settings</h1>
        <p className="ops-lead">Sign-up methods, Houses, feature flags, and footer links. These switches live in the database.</p>

        <section className="ops-block" aria-labelledby="signup-title">
          <h2 className="ops-section" id="signup-title">
            Sign up
          </h2>
          <p className="ops-lead">
            Choose which ways people can create an account. Methods you switch off are also blocked on the server.
          </p>
          <ul className="ops-switch-list">
            <MethodRow
              label="Email"
              hint="Creates accounts with name, email, and password. Admin email sign-in stays available when off."
              checked={typeof pendingSettings?.signupEmail === "boolean" ? pendingSettings.signupEmail : settings.signupEmail}
              onChange={(checked) => void patch({ signupEmail: checked })}
            />
            <MethodRow
              label="Google"
              hint={socialHint(settings.providers, "google")}
              checked={typeof pendingSettings?.signupGoogle === "boolean" ? pendingSettings.signupGoogle : settings.signupGoogle}
              disabled={!providerConfigured(settings.providers, "google")}
              onChange={(checked) => void patch({ signupGoogle: checked })}
            />
            <MethodRow
              label="Apple"
              hint={socialHint(settings.providers, "apple")}
              disabled={!providerConfigured(settings.providers, "apple")}
              checked={typeof pendingSettings?.signupApple === "boolean" ? pendingSettings.signupApple : settings.signupApple}
              onChange={(checked) => void patch({ signupApple: checked })}
            />
            <MethodRow
              label="X"
              hint={socialHint(settings.providers, "x")}
              disabled={!providerConfigured(settings.providers, "x")}
              checked={typeof pendingSettings?.signupX === "boolean" ? pendingSettings.signupX : settings.signupX}
              onChange={(checked) => void patch({ signupX: checked })}
            />
          </ul>
        </section>

        <section className="ops-block">
          <div className="ops-row ops-switch-row">
            <div>
              <span className="ops-row-title">Houses</span>
              <span className="ops-row-note">
                {settings.labelsEnabled ? "On · visible to shoppers" : "Off · hidden from shoppers"}
              </span>
            </div>
            <Switch
              checked={settings.labelsEnabled}
              onCheckedChange={(checked) => void patch({ labelsEnabled: checked })}
              aria-label="Show Houses"
            />
          </div>
        </section>

        <FeatureFlagsSection />
        <FooterLinksSection />
        <SaveStatus phase={savePhase} error={saveError} />

        <AdminDisclosure title="Advanced" testId="settings-advanced">
          <section className="ops-block">
            <div className="ops-title-row">
              <div>
                <h2 className="ops-section">Splash screen</h2>
                <p className="ops-lead">Choose the opening design for every user. Play it once to preview.</p>
              </div>
              <button
                type="button"
                className="house-ghost"
                onClick={() => {
                  writeStoredSplash(parseSplashId(settings.splashId));
                  replayBootSplash();
                }}
              >
                Play
              </button>
            </div>
            <RadioGroup
              value={parseSplashId(settings.splashId)}
              onValueChange={(value) => {
                const id = parseSplashId(value);
                writeStoredSplash(id);
                void patch({ splashId: id });
              }}
              className="ops-choice-grid"
            >
              {SPLASH_OPTIONS.map((option) => {
                const on = parseSplashId(settings.splashId) === option.id;
                return (
                  <label key={option.id} className={cn("ops-choice-card", on && "is-on")}>
                    <RadioGroupItem value={option.id} className="mt-1" aria-label={option.label} />
                    <span className="min-w-0 flex-1">
                      <span className="splash-card mb-2" data-splash={option.id}>
                        {option.id === "pieces" || option.id === "soft-power" ? (
                          <>
                            <span className="splash-card-word">Looktag</span>
                            <BootArtwork variant={option.id} preview />
                            <span className="boot-splash-count splash-card-count">4 pieces tagged</span>
                          </>
                        ) : (
                          <>
                            {option.id === "wordmark" ? null : <BootArtwork variant={option.id} preview />}
                            <span className="splash-card-word">Looktag</span>
                            {option.id === "wordmark" ? <span className="boot-wordmark-line" /> : null}
                            {option.id === "tag-draw" ? <span className="boot-splash-kicker">SHOP THE LOOK</span> : null}
                          </>
                        )}
                      </span>
                      <span className="ops-row-title">{option.label}</span>
                      <span className="ops-row-note">{option.hint}</span>
                    </span>
                  </label>
                );
              })}
            </RadioGroup>
          </section>

          <section className="ops-block">
            <div className="ops-title-row">
              <h2 className="ops-section">Rank weights</h2>
              <span className="ops-badge" data-status="hold">Revisit</span>
            </div>
            <p className="ops-lead">Points for looks, pins, and compared prices. Applies to creators and houses.</p>
            <div className="ops-form">
              <ScoreField
                id="score-look"
                label="Look"
                value={settings.scoreLook}
                onChange={(value) => void patch({ scoreLook: value })}
              />
              <ScoreField
                id="score-pin"
                label="Pin"
                value={settings.scorePin}
                onChange={(value) => void patch({ scorePin: value })}
              />
              <ScoreField
                id="score-compared"
                label="Compared"
                value={settings.scoreCompared}
                onChange={(value) => void patch({ scoreCompared: value })}
              />
            </div>
          </section>

          <PalettePicker />
        </AdminDisclosure>
      </div>
    </AppShell>
  );
}

function ScoreField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [local, setLocal] = useState(String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setLocal(String(value));
  }, [value]);

  function commit() {
    focused.current = false;
    const n = Number(local);
    if (!Number.isFinite(n)) {
      setLocal(String(value));
      return;
    }
    const next = Math.max(0, Math.min(40, Math.round(n)));
    setLocal(String(next));
    if (next !== value) onChange(next);
  }

  return (
    <div className="ops-field">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        max={40}
        value={local}
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(event) => setLocal(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
      />
    </div>
  );
}

function socialHint(providers: ProviderAvailability, method: SocialMethod): string {
  const state = providers[method];
  if (state.credentials) return "Opens a sign-in window. Credentials are set on the server, so it is on unless you switch it off.";
  if (state.broker) return "Opens a sign-in window through the shared sign-in service. Off until you switch it on.";
  return "Not configured on the server.";
}

function MethodRow({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <li className="ops-row ops-switch-row">
      <div>
        <span className="ops-row-title">{label}</span>
        <span className="ops-row-note">{hint}</span>
      </div>
      <Switch checked={checked} disabled={disabled} onCheckedChange={onChange} aria-label={`${checked ? "Hide" : "Show"} ${label} sign-up`} />
    </li>
  );
}
