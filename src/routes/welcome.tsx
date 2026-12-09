import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { ScreenTitle } from "@/components/layout/screen-title";
import { markUsernameOnboardingDone, usernameOnboardingFor } from "@/components/auth/username-gate";
import { UsernameField } from "@/components/looks/username-picker";
import { Button } from "@/components/ui/button";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { userMessage } from "@/lib/errors/user-message";
import { makeHandle } from "@/lib/looks/handle";
import { safeNext } from "@/lib/login-next";
import { completeUsernameOnboarding } from "@/lib/usernames/api";

type WelcomeSearch = { next?: string };

export const Route = createFileRoute("/welcome")({
  validateSearch: (search: Record<string, unknown>): WelcomeSearch => {
    const next = safeNext(search.next);
    return { next: next && !next.startsWith("/welcome") ? next : undefined };
  },
  head: () => ({ meta: [{ title: "Pick your username · Looktag" }, { name: "robots", content: "noindex" }] }),
  component: Welcome,
});

/** One-time pick-a-username step for brand-new Google / Apple / X accounts. */
function Welcome() {
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const { user, isPending } = useCurrentUserState();
  const [state, setState] = useState<"loading" | "pick" | "done">("loading");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const userId = user && !user.isDevFallback ? user.id : null;
  const dest = next ?? "/";

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void usernameOnboardingFor(userId).then((onboarding) => {
      if (!active) return;
      if (!onboarding) {
        setState("done");
        void navigate({ href: dest, replace: true });
        return;
      }
      setUsername((current) => current || suggestion(user?.displayName ?? ""));
      setState("pick");
    });
    return () => {
      active = false;
    };
  }, [userId, dest, navigate, user?.displayName]);

  if (isPending) return null;
  if (!user) return <RedirectToSignIn />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!userId || busy) return;
    setBusy(true);
    setError("");
    try {
      await completeUsernameOnboarding({ data: { username } });
      markUsernameOnboardingDone(userId);
      setState("done");
      await navigate({ href: dest, replace: true });
    } catch (failure) {
      setError(userMessage(failure, "Could not save your username. Try again."));
      setBusy(false);
    }
  }

  return (
    <AppShell title="Welcome" header="bar">
      <div className="mx-auto w-full max-w-md px-4 pt-6 pb-10">
        <ScreenTitle kicker="One last step">Pick your username</ScreenTitle>
        <p className="mt-2 mb-6 text-muted-foreground">
          Your username is your public Looktag link. You can change it later in You › Profile.
        </p>
        {state === "pick" ? (
          <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)} data-testid="username-onboarding">
            <UsernameField
              id="onboarding-username"
              value={username}
              current=""
              error={error}
              onChange={(value) => {
                setUsername(value);
                setError("");
              }}
            />
            <Button type="submit" disabled={busy || username.trim().length < 3}>
              {busy ? "Saving…" : "Continue"}
            </Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground" aria-live="polite">Loading…</p>
        )}
      </div>
    </AppShell>
  );
}

function suggestion(name: string): string {
  const handle = makeHandle(name, "");
  return handle === "creator" ? "" : handle;
}
