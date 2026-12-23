import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AdminDisclosure } from "@/components/admin/admin-disclosure";
import { AdminGate } from "@/components/admin/admin-gate";
import { AppShell } from "@/components/layout/app-shell";
import { LookCanvas } from "@/components/looks/look-canvas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  checkAdminClaims,
  cleanupAdminClaims,
  createAdminClaim,
  listAdminClaims,
  reissueAdminClaim,
  revokeAdminClaim,
} from "@/lib/claims/admin-api";
import { userMessage } from "@/lib/errors/user-message";
import { compressLookPhoto } from "@/lib/looks/compress-photo";
import { validateLookImage } from "@/lib/looks/image";
import { PhotoStrip } from "@/components/looks/photo-strip";
import { MOODS } from "@/lib/looks/moods";
import { emptyTag, type ProductTag } from "@/lib/looks/types";

export const Route = createFileRoute("/admin_/claims")({
  ssr: true,
  loader: async () => {
    await checkAdminClaims();
    return listAdminClaims();
  },
  headers: () => ({
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "Referrer-Policy": "no-referrer",
  }),
  head: () => ({
    meta: [
      { title: "Claims · Admin · Looktag" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: ClaimsRoute,
});

function ClaimsRoute() {
  return (
    <AdminGate>
      <ClaimsPage />
    </AdminGate>
  );
}

function ClaimsPage() {
  const initialClaims = Route.useLoaderData();
  const [claims, setClaims] = useState(initialClaims);
  const [shots, setShots] = useState<Array<{ key: string; file: File; url: string }>>([]);
  const [shotProgress, setShotProgress] = useState<Record<string, number | null>>({});
  const photoRequest = useRef(0);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [handle, setHandle] = useState("");
  const [email, setEmail] = useState("");
  const [openClaim, setOpenClaim] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [credit, setCredit] = useState("");
  const [consentNote, setConsentNote] = useState("");
  const [moods, setMoods] = useState<string[]>([]);
  const [pieces, setPieces] = useState<ProductTag[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [claimUrl, setClaimUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cleanup, setCleanup] = useState<{ claimId: string; lookId: string }[] | null>(null);

  useEffect(() => () => { photoRequest.current += 1; }, []);

  async function fileToShot(file: File, key: string) {
    validateLookImage(file);
    const imageSrc = await compressLookPhoto(file, (progress) => {
      setShotProgress((current) => ({ ...current, [key]: progress }));
    });
    const blob = await (await fetch(imageSrc)).blob();
    return { key, file: new File([blob], "claim-photo.jpg", { type: "image/jpeg" }), url: imageSrc };
  }

  async function pickPhoto(file: File | undefined, input: HTMLInputElement) {
    const request = ++photoRequest.current;
    setShots([]);
    setPieces([]);
    setSelected(null);
    setError("");
    if (!file) return;
    const key = crypto.randomUUID();
    setShotProgress({ [key]: 0 });
    try {
      const shot = await fileToShot(file, key);
      if (photoRequest.current !== request) return;
      setShots([shot]);
    } catch (failure) {
      if (photoRequest.current !== request) return;
      input.value = "";
      setError(userMessage(failure, "Could not process that photo. Try another image."));
    } finally {
      if (photoRequest.current === request) setShotProgress({});
    }
  }

  async function addExtraPhotos(files: FileList | null) {
    if (!files?.length) return;
    const room = 6 - shots.length;
    if (room <= 0) {
      setError("A look can have 6 photos.");
      return;
    }
    const chosen = Array.from(files).slice(0, room);
    if (files.length > room) setError("A look can have 6 photos.");
    for (const file of chosen) {
      const key = crypto.randomUUID();
      setShotProgress((current) => ({ ...current, [key]: 0 }));
      try {
        const shot = await fileToShot(file, key);
        setShots((current) => (current.length >= 6 ? current : [...current, shot]));
      } catch (failure) {
        setError(userMessage(failure, "Could not process that photo. Try another image."));
      } finally {
        setShotProgress((current) => ({ ...current, [key]: null }));
      }
    }
  }

  function addPin(x = 50, y = 50) {
    const piece = emptyTag(x, y);
    setPieces((current) => [...current, piece]);
    setSelected(piece.id);
  }

  function updatePin(id: string, patch: Partial<ProductTag>) {
    setPieces((current) => current.map((piece) => piece.id === id ? { ...piece, ...patch } : piece));
  }

  async function refresh() {
    try {
      setClaims(await listAdminClaims());
    } catch {
      setError("The change succeeded, but the list could not be refreshed. Reload the page after copying any link.");
    }
  }

  async function run(action: () => Promise<void>, fallback: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (failure) {
      setError(userMessage(failure, fallback));
    } finally {
      setBusy(false);
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!shots[0] || !pieces.length) {
      setError("Choose a photo and add at least one pin.");
      return;
    }
    if (pieces.some((piece) => !piece.name.trim() || !/^https?:\/\//i.test(piece.url.trim()))) {
      setError("Each pin needs a name and a valid product URL.");
      return;
    }
    void run(async () => {
      const data = new FormData();
      data.set("photo", shots[0]!.file);
      for (const extra of shots.slice(1)) data.append("gallery", extra.file);
      data.set("input", JSON.stringify({ title, caption, handle, ...(openClaim ? { open: true } : { email }), sourceUrl, credit, consentNote, moods, pieces }));
      const result = await createAdminClaim({ data });
      setClaimUrl(result.claimUrl);
      setMessage("Claim created. Copy the link now; it will not be shown again.");
      form.reset();
      setShots([]);
      setTitle("");
      setCaption("");
      setHandle("");
      setEmail("");
      setOpenClaim(false);
      setSourceUrl("");
      setCredit("");
      setConsentNote("");
      setMoods([]);
      setPieces([]);
      setSelected(null);
      setCleanup(null);
      await refresh();
    }, "Could not create claim.");
  }

  return (
    <AppShell title="Claims" backTo="/admin">
      <div className="ops-stage">
      <h1 className="ops-title">Claims</h1>
      <p className="ops-lead">
        Build a private preview for a creator. Claim links are shown only once.
      </p>
      {error ? <p role="alert" className="mb-4 text-sm text-destructive">{error}</p> : null}
      {message ? <p role="status" className="mb-4 text-sm">{message}</p> : null}
      {claimUrl ? (
        <section className="mb-6 rounded-xl border border-border p-4">
          <label htmlFor="claim-link" className="mb-2 block text-sm font-medium">Claim link</label>
          <Input id="claim-link" className="ph-no-capture" readOnly value={claimUrl} onFocus={(event) => event.currentTarget.select()} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => void run(async () => {
              await navigator.clipboard.writeText(claimUrl);
              setMessage("Link copied. It will not be shown again after you leave.");
            }, "Could not copy the link. Select and copy it manually.")}>Copy link</Button>
            <Button type="button" variant="outline" onClick={() => setClaimUrl("")}>Dismiss</Button>
          </div>
        </section>
      ) : null}
      <form onSubmit={create}>
        <fieldset disabled={busy} className="space-y-4">
        <h2 className="text-xl font-medium">Create a claim</h2>
        <label className="block space-y-1 text-sm font-medium">Photo
          <Input type="file" accept="image/*" required onChange={(event) =>
            void pickPhoto(event.currentTarget.files?.[0], event.currentTarget)} />
        </label>
        {Object.values(shotProgress).some((value) => value != null) ? <p role="status" className="text-sm">Processing photo…</p> : null}
        {shots[0] ? (
          <div className="max-w-3xl">
            <p className="mb-2 text-sm text-muted-foreground">Tap the cover to add a pin; drag a pin to move it. Extra photos are unpinned.</p>
            <LookCanvas imageSrc={shots[0].url} title={title || "Claim photo"} tags={pieces} editable
              selectedId={selected} onSelect={setSelected} onAddTag={addPin}
              onMoveTag={(id, x, y) => updatePin(id, { x, y })} />
            <Button className="mt-2" type="button" variant="outline" onClick={() => addPin()}>Add pin</Button>
            <PhotoStrip
              cover={{ imageSrc: shots[0].url }}
              extras={shots.slice(1).map((shot) => ({ key: shot.key, imageSrc: shot.url }))}
              progress={shotProgress}
              pinCount={pieces.length}
              onAdd={(files) => void addExtraPhotos(files)}
              onRemove={(key) => setShots((current) => current.filter((shot) => shot.key !== key))}
              onMove={(from, to) => setShots((current) => {
                const extras = current.slice(1);
                const next = extras.slice();
                const [item] = next.splice(from, 1);
                if (!item) return current;
                next.splice(to, 0, item);
                return [current[0]!, ...next];
              })}
              onSetCover={(key, pins) => {
                setShots((current) => {
                  const index = current.findIndex((shot) => shot.key === key);
                  if (index <= 0) return current;
                  const next = current.slice();
                  const [promoted] = next.splice(index, 1);
                  if (!promoted) return current;
                  return [promoted, ...next];
                });
                if (pins === "clear") setPieces([]);
              }}
            />
          </div>
        ) : null}
        {pieces.map((piece, index) => (
          <fieldset key={piece.id} className="space-y-3 rounded-xl border border-border p-4">
            <legend className="px-1 text-sm font-medium">Pin {index + 1}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">Piece name
                <Input required value={piece.name} onChange={(event) => updatePin(piece.id, { name: event.target.value })} />
              </label>
              <label className="space-y-1 text-sm">Product URL
                <Input required type="url" value={piece.url} onChange={(event) => updatePin(piece.id, { url: event.target.value })} />
              </label>
              <label className="space-y-1 text-sm">Brand
                <Input value={piece.brand} onChange={(event) => updatePin(piece.id, { brand: event.target.value })} />
              </label>
              <label className="space-y-1 text-sm">Price
                <Input value={piece.price} onChange={(event) => updatePin(piece.id, { price: event.target.value })} />
              </label>
              <label className="space-y-1 text-sm">Currency
                <Input value={piece.currency} onChange={(event) => updatePin(piece.id, { currency: event.target.value })} />
              </label>
              <label className="space-y-1 text-sm">Retailer
                <Input value={piece.retailerId} onChange={(event) => updatePin(piece.id, { retailerId: event.target.value })} />
              </label>
              <label className="space-y-1 text-sm">Horizontal position (%)
                <Input type="number" min="0" max="100" step="any" required value={Number.isFinite(piece.x) ? piece.x : ""}
                  onChange={(event) => updatePin(piece.id, { x: event.target.valueAsNumber })} />
              </label>
              <label className="space-y-1 text-sm">Vertical position (%)
                <Input type="number" min="0" max="100" step="any" required value={Number.isFinite(piece.y) ? piece.y : ""}
                  onChange={(event) => updatePin(piece.id, { y: event.target.valueAsNumber })} />
              </label>
            </div>
            <Button type="button" variant="outline" onClick={() => {
              setPieces((current) => current.filter((item) => item.id !== piece.id));
              if (selected === piece.id) setSelected(null);
            }}>Remove pin {index + 1}</Button>
          </fieldset>
        ))}
        <label className="block space-y-1 text-sm">Title<Input required value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label className="block space-y-1 text-sm">Caption<Textarea value={caption} onChange={(event) => setCaption(event.target.value)} /></label>
        <fieldset>
          <legend className="mb-2 text-sm">Moods</legend>
          <div className="flex flex-wrap gap-4">
            {MOODS.map((mood) => <label key={mood.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={moods.includes(mood.id)} onChange={(event) => setMoods((current) =>
                event.target.checked ? [...current, mood.id] : current.filter((id) => id !== mood.id))} />
              {mood.label}
            </label>)}
          </div>
        </fieldset>
        <label className="block space-y-1 text-sm">Creator handle<Input required value={handle} onChange={(event) => setHandle(event.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={openClaim} onChange={(event) => setOpenClaim(event.target.checked)} />
          Open claim (no email: whoever opens the link first verifies their own email)
        </label>
        {openClaim ? null : <label className="block space-y-1 text-sm">Creator email<Input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>}
        <label className="block space-y-1 text-sm">Source post URL<Input required type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} /></label>
        <label className="block space-y-1 text-sm">Photo credit<Input value={credit} onChange={(event) => setCredit(event.target.value)} /></label>
        <label className="block space-y-1 text-sm">Consent note<Textarea value={consentNote} onChange={(event) => setConsentNote(event.target.value)} /></label>
        <Button type="submit" disabled={busy || Object.values(shotProgress).some((value) => typeof value === "number") || Boolean(claimUrl)}>Create claim</Button>
        {claimUrl ? <p className="text-sm text-muted-foreground">Copy and dismiss the current link before creating another claim.</p> : null}
        </fieldset>
      </form>

      <section className="mt-10">
        <h2 className="mb-4 text-xl font-medium">Existing claims</h2>
        {claims.length === 0 ? <p className="text-sm text-muted-foreground">No claims yet.</p> : null}
        <ul className="space-y-3">
          {claims.map((claim) => (
            <li key={claim.id} className="rounded-xl border border-border p-4">
              <p className="font-medium">@{claim.target_handle} · {claim.status}</p>
              <p className="break-all text-sm text-muted-foreground">{claim.target_email ?? "Open claim"} · Look {claim.look_id}</p>
              <p className="text-sm text-muted-foreground">
                Created {new Date(claim.created_at).toISOString().slice(0, 10)} · Expires {new Date(claim.expires_at).toISOString().slice(0, 10)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {claim.status === "valid" || claim.status === "expired" ? <Button type="button" variant="outline" disabled={busy}
                  onClick={() => void run(async () => {
                    if (!window.confirm("Revoke this claim link?")) return;
                    await revokeAdminClaim({ data: { claimId: claim.id } });
                    setCleanup(null);
                    await refresh();
                    setMessage("Claim revoked.");
                  }, "Could not revoke claim.")}>Revoke</Button> : null}
                {claim.status !== "used" ? <Button type="button" variant="outline" disabled={busy || Boolean(claimUrl)}
                  onClick={() => void run(async () => {
                    if (!window.confirm("Reissue this claim? Any previous link will stop working.")) return;
                    const result = await reissueAdminClaim({ data: { claimId: claim.id } });
                    setClaimUrl(result.claimUrl);
                    setCleanup(null);
                    setMessage("Copy the new link now; it will not be shown again.");
                    await refresh();
                  }, "Could not reissue claim.")}>Reissue</Button> : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <AdminDisclosure title="Cleanup" testId="claims-cleanup">
        <p className="ops-lead">Preview unclaimed expired looks eligible for deletion before applying cleanup.</p>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void run(async () => {
          const result = await cleanupAdminClaims({ data: { apply: false } });
          setCleanup(result.looks);
        }, "Could not preview cleanup.")}>Preview cleanup</Button>
        {cleanup ? <div className="mt-3">
          <p className="text-sm">{cleanup.length} eligible {cleanup.length === 1 ? "look" : "looks"}.</p>
          {cleanup.length > 0 ? <>
            <ul className="my-2 break-all text-xs text-muted-foreground">{cleanup.map((item) => <li key={item.claimId}>{item.lookId}</li>)}</ul>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void run(async () => {
              if (!window.confirm("Permanently delete eligible unclaimed looks and their photos?")) return;
              const result = await cleanupAdminClaims({ data: { apply: true } });
              setCleanup(null);
              await refresh();
              setMessage(`Deleted ${result.looks.length} ${result.looks.length === 1 ? "look" : "looks"}.`);
            }, "Could not apply cleanup.")}>Delete eligible looks</Button>
          </> : null}
        </div> : null}
      </AdminDisclosure>
      </div>
    </AppShell>
  );
}
