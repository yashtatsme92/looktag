import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Field } from "@/components/ds";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ensureMyProfile, getMyAccount, updateMyProfile, type AccountDetails } from "@/lib/looks/api";
import {
  checkUsername,
  dismissUsernameNotice,
  dismissUsernamePrompt,
  getUsernameNotice,
  getUsernamePrompt,
} from "@/lib/usernames/api";
import { userMessage } from "@/lib/errors/user-message";
import { confirmUsername, prepareUsername } from "./username-picker-flow";

type Availability = { available: boolean; username: string; error: string | null; suggestions: string[] };

export function UsernameField({
  id,
  value,
  onChange,
  current,
  error,
  check = (username) => checkUsername({ data: { username } }),
  required = true,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  current: string;
  error?: string;
  /** Availability lookup; the signed-out sign-up form passes the public variant. */
  check?: (username: string) => Promise<Availability>;
  /** Native browser validation; the sign-up form shows its own message instead. */
  required?: boolean;
}) {
  const [result, setResult] = useState<Availability | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    let active = true;
    setResult(null);
    if (!value || value.toLowerCase() === current.toLowerCase()) {
      setChecking(false);
      return;
    }
    setChecking(true);
    const timer = window.setTimeout(() => {
      void check(value)
        .then((response) => {
          if (active) setResult(response);
        })
        .catch(() => {
          if (active) setResult({ available: false, username: value, error: "Could not check availability. Try again.", suggestions: [] });
        })
        .finally(() => {
          if (active) setChecking(false);
        });
    }, 300);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `check` is a stable lookup
  }, [value, current]);

  return (
    <Field label="Username" htmlFor={id} hint="3–24 characters. Use letters, numbers, and single . _ or - between them." error={error || result?.error || undefined}>
      <div className="flex items-center gap-1">
        <span aria-hidden="true">@</span>
        <Input id={id} value={value} required={required} minLength={required ? 3 : undefined} maxLength={24} autoComplete="username" spellCheck={false} onChange={(event) => onChange(event.target.value.toLowerCase())} />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {checking ? "Checking availability…" : result?.available ? "Available" : ""}
      </p>
      {result?.suggestions.length ? (
        <div className="flex flex-wrap gap-2 text-sm">
          <span>Try:</span>
          {result.suggestions.map((suggestion) => (
            <button type="button" className="underline" key={suggestion} onClick={() => onChange(suggestion)}>
              @{suggestion}
            </button>
          ))}
        </div>
      ) : null}
      <p className="text-sm text-muted-foreground">thelooktag.com/@{value.toLowerCase()}</p>
    </Field>
  );
}

function UsernameDialog({
  account,
  onDone,
  onCancel,
  allowSkip,
}: {
  account: AccountDetails;
  onDone: (username: string) => void;
  onCancel: () => void;
  allowSkip: boolean;
}) {
  const [username, setUsername] = useState(account.handle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function finish(skip: boolean) {
    setBusy(true);
    setError("");
    try {
      const saved = await confirmUsername(account, username, skip, allowSkip, {
        check: (value) => checkUsername({ data: { username: value } }),
        save: (current, value) => updateMyProfile({ data: { ...current, handle: value } }),
        dismiss: () => dismissUsernamePrompt(),
      });
      onDone(saved);
    } catch (failure) {
      setError(userMessage(failure, "Could not save your username. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
      <DialogContent>
        <DialogTitle>Choose your username</DialogTitle>
        <DialogDescription>Your username is your public Looktag link. You can change it later in You › Profile.</DialogDescription>
        <form className="flex flex-col gap-4" onSubmit={(event: FormEvent) => { event.preventDefault(); void finish(false); }}>
          <UsernameField id="username-picker" value={username} current={account.handle} onChange={(value) => { setUsername(value); setError(""); }} error={error} />
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Confirm username"}</Button>
          {allowSkip ? <Button type="button" variant="outline" disabled={busy} onClick={() => void finish(true)}>Skip for now</Button> : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function useUsernamePicker() {
  const [account, setAccount] = useState<AccountDetails | null>(null);
  const resolve = useRef<((username: string | null) => void) | null>(null);
  useEffect(() => () => { resolve.current?.(null); resolve.current = null; }, []);

  async function requestUsername(displayName: string): Promise<string | null> {
    try {
      const prompt = await prepareUsername(displayName, {
        load: () => getMyAccount(),
        ensure: (name) => ensureMyProfile({ data: { displayName: name } }),
        prompt: () => getUsernamePrompt(),
      });
      if (!prompt.needed) return prompt.username;
      if (resolve.current) return null;
      setAccount(prompt.account);
      return await new Promise<string | null>((done) => { resolve.current = done; });
    } catch (failure) {
      toast.error(userMessage(failure, "Could not load your username. Try again."));
      return null;
    }
  }

  function finish(username: string | null) {
    setAccount(null);
    resolve.current?.(username);
    resolve.current = null;
  }

  return {
    requestUsername,
    usernamePicker: account ? <UsernameDialog account={account} allowSkip onDone={finish} onCancel={() => finish(null)} /> : null,
  };
}

export function UsernameNotice() {
  const [notice, setNotice] = useState<{ username: string } | null>(null);
  const [account, setAccount] = useState<AccountDetails | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void getUsernameNotice().then((value) => { if (active) setNotice(value); }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function dismiss(change: boolean) {
    setBusy(true);
    try {
      const current = change ? await getMyAccount() : null;
      if (change && !current) throw new Error("Could not load your profile.");
      await dismissUsernameNotice();
      setNotice(null);
      if (current) setAccount(current);
    } catch (failure) {
      toast.error(userMessage(failure, "Could not update your notice. Try again."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {notice ? (
        <div className="mb-4 rounded-xl bg-card p-4 shadow-[var(--shadow-border)]" role="status">
          <p>Your Looktag link changed to /@{notice.username}. Want a different one?</p>
          <div className="mt-3 flex gap-2">
            <Button type="button" disabled={busy} onClick={() => void dismiss(true)}>Change</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void dismiss(false)}>Dismiss</Button>
          </div>
        </div>
      ) : null}
      {account ? <UsernameDialog account={account} allowSkip={false} onDone={() => setAccount(null)} onCancel={() => setAccount(null)} /> : null}
    </>
  );
}
