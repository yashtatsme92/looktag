import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { ScreenTitle } from "@/components/layout/screen-title";
import { AdminNav } from "@/components/observability/admin-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseUsernameCooldown } from "@/lib/admin/username-settings";
import { userMessage } from "@/lib/errors/user-message";
import {
  addReservedUsername,
  forceRenameUsername,
  getUsernameAdmin,
  releaseUsername,
  removeReservedUsername,
  updateUsernameSettings,
} from "@/lib/usernames/admin";

type AdminData = Awaited<ReturnType<typeof getUsernameAdmin>>;
type HoldDays = 30 | 90 | 365 | null;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6 rounded-xl bg-card p-5 shadow-[var(--shadow-border)]">
      <h2 className="mb-3 font-display text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function date(value: string | null) {
  if (!value) return "Forever";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString();
}

export function UsernameAdmin() {
  const [data, setData] = useState<AdminData | null>(null);
  const [holdDays, setHoldDays] = useState<HoldDays>(30);
  const [cooldownDays, setCooldownDays] = useState("0");
  const [name, setName] = useState("");
  const [userId, setUserId] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await getUsernameAdmin();
    setData(result);
    setHoldDays(result.settings.holdDays);
    setCooldownDays(String(result.settings.cooldownDays));
  }, []);

  useEffect(() => {
    let active = true;
    void getUsernameAdmin()
      .then((result) => {
        if (!active) return;
        setData(result);
        setHoldDays(result.settings.holdDays);
        setCooldownDays(String(result.settings.cooldownDays));
      })
      .catch((err) => {
        if (active) setError(userMessage(err, "Could not load usernames."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      try {
        await load();
        setNotice(success);
      } catch {
        setData(null);
        setNotice(success);
        setError("Could not refresh usernames. Retry to see the latest data.");
      }
      return true;
    } catch (err) {
      setError(userMessage(err, "Could not update usernames. Please try again."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    const days = parseUsernameCooldown(cooldownDays);
    if (days === null) {
      setError("Cooldown must be a whole number between 0 and 90 days.");
      return;
    }
    await run(
      () => updateUsernameSettings({ data: { holdDays, cooldownDays: days } }),
      "Settings saved.",
    );
  }

  async function block(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    if (await run(() => addReservedUsername({ data: { name: name.trim() } }), "Username blocked."))
      setName("");
  }

  async function forceRename(event: FormEvent) {
    event.preventDefault();
    const id = userId.trim();
    if (!id || !window.confirm(`Force user ${id} to choose a new username?`)) return;
    if (
      await run(
        () => forceRenameUsername({ data: { userId: id } }),
        "User must choose a new username.",
      )
    )
      setUserId("");
  }

  return (
    <AppShell title="Usernames" backTo="/admin">
      <ScreenTitle kicker="Moderation">Usernames</ScreenTitle>
      <AdminNav current="usernames" />
      <p className="mb-6 text-sm text-muted-foreground">
        Manage username rules, blocked names and redirects. Changes are recorded in the log.
      </p>
      {error ? (
        <p role="alert" className="mb-4 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mb-4 text-sm">
          {notice}
        </p>
      ) : null}
      {loading ? (
        <p>Loading usernames…</p>
      ) : !data ? (
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError(null);
            void load()
              .catch((err) => setError(userMessage(err, "Could not load usernames.")))
              .finally(() => setBusy(false));
          }}
        >
          Retry
        </Button>
      ) : (
        <>
          <Section title="Settings">
            <p className="mb-4 text-sm text-muted-foreground">
              Existing holds keep their original expiry when settings change.
            </p>
            <form onSubmit={(event) => void saveSettings(event)} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="username-hold">Hold old usernames for</Label>
                <select
                  id="username-hold"
                  value={holdDays ?? "forever"}
                  onChange={(event) =>
                    setHoldDays(
                      event.target.value === "forever"
                        ? null
                        : (Number(event.target.value) as HoldDays),
                    )
                  }
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                  <option value="365">365 days</option>
                  <option value="forever">Forever</option>
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="username-cooldown">Change cooldown (days)</Label>
                <Input
                  id="username-cooldown"
                  type="number"
                  min="0"
                  max="90"
                  step="1"
                  required
                  value={cooldownDays}
                  onChange={(event) => setCooldownDays(event.target.value)}
                />
              </div>
              <Button type="submit" disabled={busy}>
                Save settings
              </Button>
            </form>
          </Section>
          <Section title="Reserved and blocked names">
            <p className="mb-4 text-sm text-muted-foreground">
              System reserved names are locked. Block additional usernames to prevent their use.
            </p>
            <form
              onSubmit={(event) => void block(event)}
              className="mb-4 flex flex-wrap items-end gap-2"
            >
              <div className="min-w-40 flex-1">
                <Label htmlFor="username-block">Username</Label>
                <Input
                  id="username-block"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </div>
              <Button type="submit" disabled={busy}>
                Block username
              </Button>
            </form>
            {data.reserved.length === 0 ? (
              <p className="text-sm text-muted-foreground">No reserved names.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.reserved.map((item) => (
                  <li key={item.name} className="flex items-center justify-between gap-3 py-2">
                    <span className="break-all">@{item.name}</span>
                    {item.locked ? (
                      <span className="text-xs text-muted-foreground">Locked</span>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Unblock @${item.name}?`))
                            void run(
                              () => removeReservedUsername({ data: { name: item.name } }),
                              "Username unblocked.",
                            );
                        }}
                      >
                        Unblock
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Force rename">
            <p className="mb-4 text-sm text-muted-foreground">
              Require a user to choose a new username. The user will be notified.
            </p>
            <form
              onSubmit={(event) => void forceRename(event)}
              className="flex flex-wrap items-end gap-2"
            >
              <div className="min-w-40 flex-1">
                <Label htmlFor="username-user-id">User ID</Label>
                <Input
                  id="username-user-id"
                  value={userId}
                  onChange={(event) => setUserId(event.target.value)}
                  required
                />
              </div>
              <Button type="submit" disabled={busy}>
                Force rename
              </Button>
            </form>
          </Section>
          <Section title="Redirects and held names">
            <p className="mb-4 text-sm text-muted-foreground">
              Releasing a held name removes its redirect and makes it available again.
            </p>
            {data.redirects.length === 0 ? (
              <p className="text-sm text-muted-foreground">No redirects.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.redirects.map((item) => (
                  <li
                    key={item.oldHandle}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="break-all">@{item.oldHandle}</p>
                      <p className="break-all text-xs text-muted-foreground">
                        User: {item.userId ?? "None"} · Expires: {date(item.expiresAt)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Release @${item.oldHandle} and remove its redirect?`))
                          void run(
                            () => releaseUsername({ data: { name: item.oldHandle } }),
                            "Username released.",
                          );
                      }}
                    >
                      Release
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Username log">
            {data.log.length === 0 ? (
              <p className="text-sm text-muted-foreground">No username activity.</p>
            ) : (
              <ol className="divide-y divide-border">
                {data.log.map((entry) => (
                  <li key={entry.id} className="break-words py-3 text-sm">
                    <p className="font-medium">
                      {entry.action} · {date(entry.createdAt)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {entry.oldHandle ? `@${entry.oldHandle}` : "—"} →{" "}
                      {entry.newHandle ? `@${entry.newHandle}` : "—"}
                      {" · "}User: {entry.userId ?? "—"} · Actor: {entry.actorId ?? "—"}
                    </p>
                    {entry.reason ? (
                      <p className="text-xs text-muted-foreground">Reason: {entry.reason}</p>
                    ) : null}
                    {entry.expiresAt ? (
                      <p className="text-xs text-muted-foreground">
                        Expires: {date(entry.expiresAt)}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </>
      )}
    </AppShell>
  );
}
