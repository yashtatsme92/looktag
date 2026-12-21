import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { contactEmail } from "@/config/footer";

export const Route = createFileRoute("/account-deletion")({
  validateSearch: (search: Record<string, unknown>): { deleted?: boolean } => ({
    deleted:
      search.deleted === true || search.deleted === 1 || search.deleted === "1" || search.deleted === "true"
        ? true
        : undefined,
  }),
  loader: () => ({ contactEmail: contactEmail() }),
  head: () => ({ meta: [{ title: "Delete account — Looktag" }] }),
  component: AccountDeletionPage,
});

function AccountDeletionPage() {
  const { contactEmail: email } = Route.useLoaderData();
  const { deleted } = Route.useSearch();
  const { user, isPending } = useCurrentUserState();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(() => {
    if (deleted === true) return true;
    if (typeof window === "undefined") return false;
    try {
      return window.sessionStorage.getItem("looktag-account-deleted") === "1";
    } catch {
      return false;
    }
  });
  const [error, setError] = useState("");
  const signedIn = Boolean(user) && authEnabled;

  useEffect(() => {
    if (!done) return;
    try {
      window.sessionStorage.removeItem("looktag-account-deleted");
    } catch {
      // Ignore storage failures after the confirmation is already on screen.
    }
  }, [done]);

  async function deleteAccount() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/me", { method: "DELETE", credentials: "same-origin" });
      if (response.status === 401) {
        setError("Sign in to delete your account.");
        return;
      }
      if (!response.ok) {
        setError("We couldn't delete your account. Please try again.");
        return;
      }
      try {
        window.sessionStorage.setItem("looktag-account-deleted", "1");
      } catch {
        // Confirmation can still ride the query string.
      }
      window.location.replace("/account-deletion?deleted=1");
      return;
    } catch {
      setError("We couldn't delete your account. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Delete account" backTo="/privacy">
      <article className="mx-auto max-w-prose py-6 text-sm leading-relaxed" data-testid="account-deletion">
        <h1 className="font-display mb-4 text-3xl">Delete your account</h1>
        {done ? (
          <p>Your Looktag account is deleted. Your profile, looks, saves, and follows are gone, and you are signed out.</p>
        ) : (
          <>
            <p>
              Deleting your account is permanent. Looktag removes your profile, looks and photos, saves, follows, and
              sign-in sessions. Other people's looks stay on Looktag.
            </p>
            {isPending ? <p className="mt-4 text-muted-foreground">Checking whether you are signed in…</p> : null}
            {!isPending && signedIn ? (
              <div className="mt-6 rounded-[12px] bg-card p-4 shadow-[var(--shadow-border)]">
                <p className="font-medium">Signed in as {user?.primaryEmail ?? "your account"}</p>
                {!confirming ? (
                  <Button
                    type="button"
                    variant="destructive"
                    className="mt-4 min-h-11 rounded-[12px]"
                    onClick={() => setConfirming(true)}
                  >
                    Delete account
                  </Button>
                ) : (
                  <div className="mt-4 flex flex-col gap-3">
                    <p>This cannot be undone. Delete your profile and looks now?</p>
                    <div className="flex flex-wrap gap-3">
                      <Button
                        type="button"
                        variant="destructive"
                        className="min-h-11 rounded-[12px]"
                        disabled={busy}
                        onClick={() => void deleteAccount()}
                      >
                        {busy ? "Deleting…" : "Delete forever"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 rounded-[12px]"
                        disabled={busy}
                        onClick={() => setConfirming(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
            {!isPending && !signedIn ? (
              <div className="mt-6">
                <p>
                  Sign in to delete the account yourself. After you sign in, return here and confirm deletion.
                </p>
                <Button asChild className="mt-4 min-h-11 rounded-[12px]">
                  <Link to="/login" search={{ next: "/account-deletion" }}>
                    Sign in to delete
                  </Link>
                </Button>
              </div>
            ) : null}
            <p className="mt-6">
              If you cannot sign in, write to{" "}
              <a className="underline" href={`mailto:${email}`}>
                {email}
              </a>{" "}
              from the email on the account and we will delete it.
            </p>
          </>
        )}
        {error ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </article>
    </AppShell>
  );
}
