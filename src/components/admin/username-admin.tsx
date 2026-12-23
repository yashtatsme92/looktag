import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AdminDisclosure } from "@/components/admin/admin-disclosure";
import { AppShell } from "@/components/layout/app-shell";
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
    <section className="ops-block">
      <h2 className="ops-section">{title}</h2>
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
      <div className="ops-stage">
        <h1 className="ops-title">Usernames</h1>
        <p className="ops-lead">Manage blocked names and force rename. Rules, redirects, and the log sit under History & rules.</p>
        {error ? (
          <p role="alert" className="ops-lead text-destructive">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="ops-lead">
            {notice}
          </p>
        ) : null}
        {loading ? (
          <p className="ops-lead">Loading usernames…</p>
        ) : !data ? (
          <button
            type="button"
            className="house-primary"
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
          </button>
        ) : (
          <>
            <Section title="Reserved and blocked names">
              <p className="ops-lead">System reserved names are locked. Block additional usernames to prevent their use.</p>
              <form onSubmit={(event) => void block(event)} className="ops-form">
                <div className="ops-field">
                  <Label htmlFor="username-block">Username</Label>
                  <Input
                    id="username-block"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                  />
                </div>
                <button type="submit" className="house-primary" disabled={busy}>
                  Block username
                </button>
              </form>
              {data.reserved.length === 0 ? (
                <p className="ops-lead">No reserved names.</p>
              ) : (
                <ul className="ops-switch-list">
                  {data.reserved.map((item) => (
                    <li key={item.name} className="ops-row ops-switch-row">
                      <span className="ops-row-title">@{item.name}</span>
                      {item.locked ? (
                        <span className="ops-row-note">Locked</span>
                      ) : (
                        <button
                          type="button"
                          className="house-ghost"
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
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
            <Section title="Force rename">
              <p className="ops-lead">Require a user to choose a new username. The user will be notified.</p>
              <form onSubmit={(event) => void forceRename(event)} className="ops-form">
                <div className="ops-field">
                  <Label htmlFor="username-user-id">User ID</Label>
                  <Input
                    id="username-user-id"
                    value={userId}
                    onChange={(event) => setUserId(event.target.value)}
                    required
                  />
                </div>
                <button type="submit" className="house-ghost" disabled={busy}>
                  Force rename
                </button>
              </form>
            </Section>
            <AdminDisclosure title="History & rules" testId="usernames-history">
              <Section title="Settings">
                <p className="ops-lead">Existing holds keep their original expiry when settings change.</p>
                <form onSubmit={(event) => void saveSettings(event)} className="ops-form">
                  <div className="ops-field">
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
                      className="ops-select"
                    >
                      <option value="30">30 days</option>
                      <option value="90">90 days</option>
                      <option value="365">365 days</option>
                      <option value="forever">Forever</option>
                    </select>
                  </div>
                  <div className="ops-field">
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
                  <button type="submit" className="house-ghost" disabled={busy}>
                    Save settings
                  </button>
                </form>
              </Section>
              <Section title="Redirects and held names">
                <p className="ops-lead">Releasing a held name removes its redirect and makes it available again.</p>
                {data.redirects.length === 0 ? (
                  <p className="ops-lead">No redirects.</p>
                ) : (
                  <ul className="ops-switch-list">
                    {data.redirects.map((item) => (
                      <li key={item.oldHandle} className="ops-row ops-switch-row">
                        <div>
                          <span className="ops-row-title">@{item.oldHandle}</span>
                          <span className="ops-row-note">
                            User: {item.userId ?? "None"} · Expires: {date(item.expiresAt)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="house-ghost"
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
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
              <Section title="Username log">
                {data.log.length === 0 ? (
                  <p className="ops-lead">No username activity.</p>
                ) : (
                  <ol className="ops-switch-list">
                    {data.log.map((entry) => (
                      <li key={entry.id} className="ops-card">
                        <p className="ops-row-title">
                          {entry.action} · {date(entry.createdAt)}
                        </p>
                        <p className="ops-row-note">
                          {entry.oldHandle ? `@${entry.oldHandle}` : "—"} →{" "}
                          {entry.newHandle ? `@${entry.newHandle}` : "—"}
                          {" · "}User: {entry.userId ?? "—"} · Actor: {entry.actorId ?? "—"}
                        </p>
                        {entry.reason ? <p className="ops-row-note">Reason: {entry.reason}</p> : null}
                        {entry.expiresAt ? <p className="ops-row-note">Expires: {date(entry.expiresAt)}</p> : null}
                      </li>
                    ))}
                  </ol>
                )}
              </Section>
            </AdminDisclosure>
          </>
        )}
      </div>
    </AppShell>
  );
}
