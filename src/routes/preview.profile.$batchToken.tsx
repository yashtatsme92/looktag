import { useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { LookGallery } from "@/components/looks/look-gallery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics/runtime";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { beginBatchClaim, getBatchPreview, resendBatchVerification, verifyBatchCode } from "@/lib/claims/api";
import { profileLabel, profileMonogram } from "@/lib/claims/batch";
import { userMessage } from "@/lib/errors/user-message";
import type { Look } from "@/lib/looks/types";

const neutralUnavailable = "This link is no longer available. Ask the person who shared it for a new one.";

export const Route = createFileRoute("/preview/profile/$batchToken")({
  ssr: true,
  loader: ({ params }) => getBatchPreview({ data: params.batchToken }),
  headers: () => ({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
  }),
  head: () => ({
    meta: [
      { title: "Your Looktag is ready · Looktag" },
      { name: "description", content: "A private preview of looks made for you on Looktag." },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { property: "og:image", content: "/og.jpg" },
    ],
  }),
  component: ProfileClaimPreview,
});

function ProfileClaimPreview() {
  const { batchToken } = Route.useParams();
  const preview = Route.useLoaderData();
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");
  const [claimEmail, setClaimEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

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

  const count = preview.looks.length;
  const openClaim = preview.open;
  const openEmail = emailTouched ? claimEmail : claimEmail || user?.primaryEmail || "";
  const opened = preview.looks.find((look) => look.id === openId) ?? null;

  async function claim(email?: string) {
    if (!user || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await beginBatchClaim({ data: email === undefined ? { token: batchToken } : { token: batchToken, email } });
      if (result.result === "claimed") {
        track("claim_batch_claimed");
        await navigate({ to: "/login", search: { pane: "drafts" }, replace: true });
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
      const result = await verifyBatchCode({ data: { token: batchToken, code } });
      if (result.result === "claimed") {
        track("claim_batch_claimed");
        await navigate({ to: "/login", search: { pane: "drafts" }, replace: true });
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
      const result = await resendBatchVerification({ data: openClaim ? { token: batchToken, email: openEmail } : { token: batchToken } });
      if (result.result === "code_sent") setMessage(`A new code was sent to ${result.maskedEmail}.`);
      else setError(neutralUnavailable);
    } catch (failure) {
      setError(userMessage(failure, "Could not send another code yet."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Your Looktag is ready" header="bar">
      <main className="claim-profile">
        <p className="claim-profile-private">Only people with this link can see it</p>
        <p className="claim-profile-kicker">Private preview</p>
        <h1>Your Looktag is ready</h1>
        <p className="claim-profile-lead">
          Nothing is live yet. Claim your looks to review them privately; each stays unpublished until you publish it.
        </p>
        <div className="claim-profile-id">
          <span className="claim-profile-mark" aria-hidden="true">{profileMonogram(preview.handle)}</span>
          <div>
            <p className="claim-profile-name">{profileLabel(preview.handle)}</p>
            <p className="claim-profile-handle">@{preview.handle}</p>
          </div>
        </div>
        <p className="claim-profile-count">Looks · {count} {count === 1 ? "look" : "looks"}</p>
        <ul className="claim-profile-grid">
          {preview.looks.map((look) => (
            <li key={look.id}>
              <button type="button" className="claim-profile-tile" onClick={() => setOpenId(look.id)} aria-pressed={openId === look.id}>
                <span className="claim-profile-frame">
                  {look.imageSrc ? <img src={look.imageSrc} alt="" /> : null}
                </span>
                <span className="claim-profile-tile-title">{look.title}</span>
                <span className="claim-profile-ready">Ready to review</span>
              </button>
            </li>
          ))}
        </ul>
        {opened ? <LookDetail look={opened} onClose={() => setOpenId(null)} /> : null}
        <div className="claim-profile-claim">
          {error ? <p role="alert" className="claim-profile-error">{error}</p> : null}
          {isPending ? null : user ? (
            needsCode ? (
              <form className="claim-profile-form" onSubmit={(event) => void submitCode(event)}>
                <label htmlFor="batch-claim-code">
                  {message || `Enter the code sent to ${preview.maskedEmail}.`}
                </label>
                <Input
                  id="batch-claim-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                />
                <div className="claim-profile-form-actions">
                  <Button type="submit" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Verify code"}</Button>
                  <Button type="button" variant="outline" disabled={busy} onClick={() => void resend()}>Resend code</Button>
                </div>
              </form>
            ) : openClaim ? (
              <form className="claim-profile-form" onSubmit={(event) => { event.preventDefault(); void claim(openEmail.trim()); }}>
                <label htmlFor="batch-claim-email">Your email. We'll send a 6-digit code to confirm it's yours.</label>
                <Input
                  id="batch-claim-email"
                  type="email"
                  value={openEmail}
                  onChange={(event) => { setEmailTouched(true); setClaimEmail(event.target.value); }}
                  autoComplete="email"
                  maxLength={254}
                  required
                />
                <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Claim your Looktag"}</Button>
              </form>
            ) : (
              <Button type="button" disabled={busy} onClick={() => void claim()}>
                {busy ? "Claiming…" : "Claim your Looktag"}
              </Button>
            )
          ) : (
            <Button
              type="button"
              onClick={() => void navigate({
                to: "/login",
                search: { next: `/preview/profile/${batchToken}` },
              })}
            >
              Claim your Looktag
            </Button>
          )}
          <p className="claim-profile-note">
            One email code claims all {count} {count === 1 ? "look" : "looks"}. Nothing is public until you claim and publish.
          </p>
        </div>
      </main>
    </AppShell>
  );
}

function LookDetail({ look, onClose }: { look: Look; onClose: () => void }) {
  const imageSrc = look.images?.original || look.imageSrc;
  return (
    <section className="claim-profile-detail" aria-label={look.title}>
      <button type="button" className="claim-profile-back" onClick={onClose}>All looks</button>
      <h2>{look.title}</h2>
      <LookGallery frame="plain" className="mt-4 w-full" look={{ ...look, imageSrc }} />
      {look.caption ? <p className="claim-profile-caption">{look.caption}</p> : null}
      {look.tags.length ? (
        <ul className="claim-profile-pieces">
          {look.tags.map((tag) => (
            <li key={tag.id}>{tag.name}{tag.brand ? ` · ${tag.brand}` : ""}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
