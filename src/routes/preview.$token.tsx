import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { LookCanvas } from "@/components/looks/look-canvas";
import { ProductList } from "@/components/looks/product-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { beginClaim, getClaimPreview, resendClaimVerification, verifyClaimCode } from "@/lib/claims/api";
import { userMessage } from "@/lib/errors/user-message";

const neutralUnavailable = "This link is no longer available. Ask the person who shared it for a new one.";

export const Route = createFileRoute("/preview/$token")({
  ssr: true,
  loader: ({ params }) => getClaimPreview({ data: params.token }),
  headers: () => ({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
  }),
  head: () => ({
    meta: [
      { title: "A look made for you · Looktag" },
      { name: "description", content: "A creator has made a look for you on Looktag." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { property: "og:image", content: "/og.jpg" },
    ],
  }),
  component: ClaimPreview,
});

function ClaimPreview() {
  const { token } = Route.useParams();
  const preview = Route.useLoaderData();
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");
  // Open claims: the claimant's own email (prefilled from the account).
  const [claimEmail, setClaimEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (preview.status !== "valid") {
    return (
      <AppShell title="A look for you">
        <div className="mx-auto max-w-xl px-4 py-10 text-center">
          <h1 className="font-display text-4xl">This look is unavailable</h1>
          <p className="mt-3 text-muted-foreground">{neutralUnavailable}</p>
        </div>
      </AppShell>
    );
  }

  async function claim(email?: string) {
    if (!user || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await beginClaim({ data: email === undefined ? { token } : { token, email } });
      if (result.result === "claimed") {
        await navigate({ to: "/looks/$lookId/edit", params: { lookId: result.lookId }, replace: true });
      } else if (result.result === "code_sent") {
        setNeedsCode(true);
        setMessage(`Enter the 6-digit code sent to ${result.maskedEmail}.`);
      } else if (result.result === "email_required") {
        setError("Enter your email address.");
      } else {
        setError(neutralUnavailable);
      }
    } catch (failure) {
      setError(userMessage(failure, "Could not start the claim. Try again."));
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await verifyClaimCode({ data: { token, code } });
      if (result.result === "claimed") {
        await navigate({ to: "/looks/$lookId/edit", params: { lookId: result.lookId }, replace: true });
      } else if (result.result === "code_wrong") {
        setError("That code did not match. Check it and try again.");
      } else if (result.result === "code_expired") {
        setError("That code has expired. Request a new one.");
      } else {
        setError(neutralUnavailable);
      }
    } catch (failure) {
      setError(userMessage(failure, "Could not verify the code. Try again."));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await resendClaimVerification({ data: openClaim ? { token, email: openEmail } : { token } });
      if (result.result === "code_sent") setMessage(`A new code was sent to ${result.maskedEmail}.`);
      else setError(neutralUnavailable);
    } catch (failure) {
      setError(userMessage(failure, "Could not send another code yet."));
    } finally {
      setBusy(false);
    }
  }

  const { look, credit, maskedEmail } = preview;
  const openClaim = preview.open === true;
  const openEmail = emailTouched ? claimEmail : claimEmail || user?.primaryEmail || "";

  function submitEmail(event: FormEvent) {
    event.preventDefault();
    void claim(openEmail.trim());
  }
  const imageSrc = look.images?.original || look.imageSrc;
  return (
    <AppShell title="A look for you" header="bar">
      <main className="mx-auto w-full max-w-3xl px-4 py-8">
        <h1 className="font-display text-4xl">{look.title}</h1>
        <p className="mt-2 text-muted-foreground">A look made for you by {look.creator}</p>
        <LookCanvas
          className="mt-6 w-full rounded-2xl"
          imageSrc={imageSrc}
          title={look.title}
          tags={look.tags}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onHiddenPieces={() => document.getElementById("preview-pieces")?.scrollIntoView({ behavior: "smooth" })}
        />
        {look.caption ? <p className="mt-4 whitespace-pre-wrap">{look.caption}</p> : null}
        <div id="preview-pieces" className="mt-5">
          <ProductList
            tags={look.tags}
            selectedId={selectedId}
            onSelect={setSelectedId}
            shoppable
            lookSrc={imageSrc}
            privatePreview
          />
        </div>
        {credit ? <p className="mt-5 text-sm text-muted-foreground">{credit}</p> : null}
        <p className="mt-8 font-display text-2xl">Nothing is live yet</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Claim this look to review it privately. It will stay unpublished until you choose to publish it.
        </p>
        {isPending ? null : user ? (
          needsCode ? (
            <form className="mt-5 max-w-sm space-y-3" onSubmit={(event) => void submitCode(event)}>
              <label className="block text-sm" htmlFor="claim-code">
                {message || `Enter the code sent to ${maskedEmail}.`}
              </label>
              <Input
                id="claim-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Verify code"}</Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => void resend()}>Resend code</Button>
              </div>
              {openClaim ? (
                <button
                  type="button"
                  className="text-sm text-muted-foreground underline underline-offset-4"
                  disabled={busy}
                  onClick={() => { setNeedsCode(false); setCode(""); setMessage(""); setError(""); }}
                >
                  Use a different email
                </button>
              ) : null}
            </form>
          ) : openClaim ? (
            <form className="mt-5 max-w-sm space-y-3" onSubmit={submitEmail}>
              <label className="block text-sm" htmlFor="claim-email">
                Your email. We'll send a 6-digit code to confirm it's yours.
              </label>
              <Input
                id="claim-email"
                type="email"
                value={openEmail}
                onChange={(event) => { setEmailTouched(true); setClaimEmail(event.target.value); }}
                autoComplete="email"
                maxLength={254}
                required
              />
              <Button type="submit" disabled={busy || !openEmail.trim()}>{busy ? "Sending…" : "Send code"}</Button>
            </form>
          ) : (
            <Button className="mt-5" disabled={busy} onClick={() => void claim()}>
              {busy ? "Preparing…" : "Claim this look"}
            </Button>
          )
        ) : (
          <Button asChild className="mt-5">
            <Link to="/login" search={{ next: `/preview/${token}` }}>Sign in to claim this look</Link>
          </Button>
        )}
        {error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
      </main>
    </AppShell>
  );
}
