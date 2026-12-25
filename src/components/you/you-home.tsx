import { CreatorInsightsSummary, lookCountsLabel, useCreatorInsights } from "@/components/you/creator-insights";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "@tanstack/react-router";
import { HangtagIcon } from "@/components/home/hangtag-icon";
import { AccountSheet } from "@/components/home/account-sheet";
import { ImgSlot } from "@/components/ds/img-slot";
import { Skeleton, SkeletonGrid } from "@/components/ds/skeleton";
import { toast } from "sonner";
import { COPY } from "@/lib/errors/copy";
import { userMessage } from "@/lib/errors/user-message";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { signOut } from "@/lib/auth/client";
import type { AppUser } from "@/lib/auth/use-current-user";
import { useAdminStatus } from "@/lib/admin/admin-status";
import { getMyLooks, publishMyLook, unpublishMyLook } from "@/lib/claims/owner-api";
import { getMyAccount } from "@/lib/looks/api";
import { lookVisibilityCopy, type LookVisibilityAction } from "@/lib/looks/look-visibility";
import { useOverlay } from "@/lib/overlay/use-overlay";
import { useChromeLayout } from "@/lib/pwa/use-wide-layout";
import { resetFeedTuning } from "@/lib/home/follows";
import { CREATE_DRAFT_KEY } from "@/lib/looks/create-draft";
import { useAccountSavedLoading, useSavedLookIds } from "@/lib/account/library";
import { useLooksStore } from "@/lib/looks/store";
import type { Look } from "@/lib/looks/types";
import { useCachedLoad } from "@/lib/loading/cached-load";
import { useDelayedLoad } from "@/lib/loading/delayed-load";
import { readTestLoadDelay, settleLoad } from "@/lib/loading/test-delay";
import { UsernameNotice } from "@/components/looks/username-picker";
import { useConsent } from "@/components/consent/consent-ui";
import { useFeedback } from "@/lib/feedback/store";

export type YouPane = "saved" | "drafts" | "profile";

type DraftCard = {
  title: string;
  imageSrc: string;
  pins: number;
  updatedAt: number;
};

type OwnedLooksData = {
  unpublished: Look[];
  published: Look[];
};

const EMPTY_OWNED_LOOKS: OwnedLooksData = { unpublished: [], published: [] };

export function YouHome({ user, initialPane = "saved" }: { user: AppUser | null; initialPane?: YouPane }) {
  const navigate = useNavigate();
  const [pane, setPane] = useState<YouPane>(initialPane);
  const [sheetOpen, setSheetOpen] = useState(false);
  const saved = useSavedItems(user?.id ?? null);
  const draft = useCreateDraft();
  const guest = !user;
  const { openChoices, analyticsOn } = useConsent();

  useEffect(() => {
    setPane(initialPane);
  }, [initialPane]);

  return (
    <div className="you-home">
      <header className="you-bar">
        <span className="w-11" />
        <h1 className="you-title">You</h1>
        <span className="w-11" />
      </header>
      <div className="you-switch" role="tablist" aria-label="You">
        {(
          [
            ["saved", "Saved"],
            ["drafts", "Drafts"],
            ["profile", "Profile"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={pane === id}
            className="you-switch-item"
            data-on={pane === id ? "true" : "false"}
            onClick={() => {
              setPane(id);
              void navigate({
                to: "/login",
                search: id === "saved" ? {} : { pane: id },
                replace: true,
                resetScroll: false,
              });
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {pane === "saved" ? (
        <SavedPane
          saved={saved.looks}
          loading={saved.loading}
          guest={guest}
          userId={user?.id ?? null}
          onSignIn={() => setSheetOpen(true)}
        />
      ) : null}
      {pane === "drafts" ? <DraftsPane draft={draft} user={user} /> : null}
      {pane === "profile" ? <ProfilePane user={user} onSignIn={() => setSheetOpen(true)} /> : null}

      <button type="button" className="you-feedback" data-testid="you-feedback" onClick={() => useFeedback.getState().show("you")}>
        Send feedback
      </button>
      <div className="you-privacy">
        <button type="button" className="you-privacy-row" onClick={openChoices}>
          <span>Privacy choices</span>
          <span className="you-privacy-state">{analyticsOn ? "Analytics on" : "Analytics off"} ›</span>
        </button>
        <a className="you-privacy-policy" href="/privacy">Privacy policy</a>
        {user ? <a className="you-privacy-policy" href="/account-deletion">Delete account</a> : null}
      </div>

      <AccountSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Sign in to sync You"
        primary="Continue with email"
        secondary="Cancel"
        next="/login"
      />
    </div>
  );
}

function SavedPane({
  saved,
  loading,
  guest,
  userId,
  onSignIn,
}: {
  saved: Look[];
  loading: boolean;
  guest: boolean;
  userId: string | null;
  onSignIn: () => void;
}) {
  const loadingRef = useRef(loading);
  const savedRef = useRef(saved);
  loadingRef.current = loading;
  savedRef.current = saved;
  const cacheKey = userId
    ? `you:saved:account:${userId}`
    : `you:saved:guest:${saved.map((look) => look.id).join(",") || "empty"}`;
  const savedLoad = useDelayedLoad(
    () =>
      settleLoad(
        (async () => {
          const started = Date.now();
          while (loadingRef.current && Date.now() - started < 10_000) {
            await new Promise((resolve) => setTimeout(resolve, 40));
          }
          if (loadingRef.current) throw new Error("Loading timed out");
          return savedRef.current;
        })(),
      ),
    { cacheKey },
  );
  const artificialDelay = typeof window !== "undefined" && readTestLoadDelay() > 0;
  const waiting = savedLoad.phase === "waiting" && (loading || artificialDelay);

  if (savedLoad.phase === "skeleton") {
    return (
      <div aria-busy="true">
        <SkeletonGrid count={4} captions />
      </div>
    );
  }
  if (savedLoad.phase === "error") {
    return (
      <div className="you-empty-body" role="alert" aria-live="polite">
        <p>{COPY.loadSaved}</p>
        <button type="button" className="house-ghost mt-3" onClick={() => window.location.reload()}>
          {COPY.tryAgain}
        </button>
      </div>
    );
  }
  if (waiting) return <div className="you-saved-pending" aria-busy="true" />;
  const looks = loading && savedLoad.data ? savedLoad.data : saved;
  if (looks.length === 0) {
    return (
      <div className="you-empty you-empty-card">
        <span className="you-empty-chip" aria-hidden>
          <HangtagIcon className="size-5" />
        </span>
        <p className="you-empty-title you-empty-title-lg">{guest ? "Saved" : "Nothing saved yet"}</p>
        <p className="you-empty-body">
          {guest
            ? "Save looks while you browse"
            : "Hangtag looks you love while you browse. They land here."}
        </p>
        {guest ? (
          <button type="button" className="create-btn-primary you-sign-in" onClick={onSignIn}>
            Sign in
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <ul className="you-grid">
      {looks.map((look) => (
        <li key={look.id}>
          <Link to="/looks/$lookId" params={{ lookId: look.id }} className="you-card">
            {look.imageSrc ? (
              <ImgSlot src={look.imageSrc} alt="" slotClassName="img-slot-fill you-card-photo" />
            ) : (
              <span className="you-card-photo you-card-empty" />
            )}
            <span className="you-hangtag">
              <HangtagIcon className="you-hangtag-icon" />
              <span className="you-hangtag-name">{look.title.trim() || "Untitled"}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function LookVisibilityDialog({
  open,
  action,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  action: LookVisibilityAction;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const phone = useChromeLayout() === "phone";
  const copy = lookVisibilityCopy(action);
  useOverlay(open, ref, () => {
    if (!busy) onCancel();
  });

  // One host for the life of the pane. Resizing across 768px reparents it
  // instead of giving createPortal a new node, which would unmount the buttons.
  useLayoutEffect(() => {
    const node = document.createElement("div");
    node.className = "you-confirm-root";
    node.setAttribute("data-you-confirm", "");
    hostRef.current = node;
    setHost(node);
    return () => {
      node.remove();
      hostRef.current = null;
      setHost(null);
    };
  }, []);

  useLayoutEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    if (!open) {
      node.remove();
      return;
    }
    const parent = phone ? (document.getElementById("native-screen") ?? document.body) : document.body;
    node.setAttribute("data-confirm-host", phone ? "phone" : "wide");
    if (node.parentElement !== parent) parent.appendChild(node);
  }, [open, phone, host]);

  if (!open || !host) return null;
  return createPortal(
    <>
      <div
        className="you-confirm-scrim"
        onClick={() => {
          if (!busy) onCancel();
        }}
      />
      <div
        ref={ref}
        className="you-confirm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="you-confirm-title"
        aria-describedby="you-confirm-body"
        aria-busy={busy || undefined}
        tabIndex={-1}
        data-overlay-root=""
      >
        <h2 id="you-confirm-title" className="you-confirm-title">{copy.title}</h2>
        <p id="you-confirm-body" className="you-confirm-body">{copy.body}</p>
        <div className="you-confirm-actions">
          <button type="button" className="you-look-action you-look-action--ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="you-look-action you-look-action--primary" onClick={onConfirm} disabled={busy}>
            {busy ? copy.pending : copy.confirm}
          </button>
        </div>
      </div>
    </>,
    host,
  );
}

function DraftsPane({ draft, user }: { draft: DraftCard | null; user: AppUser | null }) {
  const userId = user?.id ?? null;
  const [ownedOverride, setOwnedOverride] = useState<OwnedLooksData | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [busyId, setBusyId] = useState("");
  const [confirm, setConfirm] = useState<{ look: Look; action: LookVisibilityAction } | null>(null);
  const inflight = useRef(false);
  const upsertLookLocal = useLooksStore((s) => s.upsertLookLocal);
  const removeLookLocal = useLooksStore((s) => s.removeLookLocal);

  useEffect(() => {
    setOwnedOverride(null);
  }, [userId, reloadTick]);

  const insights = useCreatorInsights(userId, reloadTick);
  const ownedLoad = useDelayedLoad(
    () => settleLoad(userId ? getMyLooks() : Promise.resolve(EMPTY_OWNED_LOOKS)),
    { cacheKey: userId ? `you:owned:${userId}:${reloadTick}` : "you:owned:guest" },
  );
  const draftLoad = useCachedLoad(draft, draft ? `you:draft:${draft.updatedAt}` : "you:draft:empty");

  if (draftLoad.skeleton || (userId && ownedLoad.phase === "skeleton")) {
    return (
      <div className="you-drafts" aria-busy="true">
        <Skeleton className="skeleton-draft-row" />
        <Skeleton className="skeleton-draft-row" />
      </div>
    );
  }

  if (userId && ownedLoad.phase === "waiting") {
    return <div className="you-drafts" aria-busy="true" />;
  }

  const owned = ownedOverride ?? ownedLoad.data ?? EMPTY_OWNED_LOOKS;
  const ownedError =
    userId && ownedLoad.phase === "error"
      ? userMessage(ownedLoad.error, "Could not load your looks.")
      : "";

  const ask = (look: Look, action: LookVisibilityAction) => {
    if (inflight.current) return;
    setConfirm({ look, action });
  };

  const dismissConfirm = () => {
    if (inflight.current) return;
    setConfirm(null);
  };

  const confirmVisibility = () => {
    if (!confirm || inflight.current) return;
    const { look, action } = confirm;
    const copy = lookVisibilityCopy(action);
    inflight.current = true;
    setBusyId(look.id);
    const request = action === "publish" ? publishMyLook({ data: look.id }) : unpublishMyLook({ data: look.id });
    void request
      .then((next) => {
        setOwnedOverride((prev) => {
          const current = prev ?? ownedLoad.data ?? EMPTY_OWNED_LOOKS;
          if (action === "publish") {
            return {
              unpublished: current.unpublished.filter((item) => item.id !== look.id),
              published: [next, ...current.published.filter((item) => item.id !== next.id)].sort(
                (a, b) => b.createdAt - a.createdAt,
              ),
            };
          }
          return {
            unpublished: [next, ...current.unpublished.filter((item) => item.id !== next.id)].sort(
              (a, b) => b.createdAt - a.createdAt,
            ),
            published: current.published.filter((item) => item.id !== look.id),
          };
        });
        if (action === "publish") upsertLookLocal(next);
        else removeLookLocal(look.id);
        setConfirm(null);
        toast.success(copy.success);
      })
      .catch((failure) => toast.error(userMessage(failure, copy.error)))
      .finally(() => {
        inflight.current = false;
        setBusyId("");
      });
  };

  const hasAny = Boolean(draft) || owned.unpublished.length > 0 || owned.published.length > 0;
  if (!hasAny && !ownedError) {
    return (
      <div className="you-empty">
        <p className="you-empty-title">In progress</p>
        <p className="you-empty-body">A look you start on Create stays here until you publish.</p>
      </div>
    );
  }

  const when = draft ? draftLabel(draft.updatedAt) : "";
  return (
    <div className="you-drafts">
      {ownedError ? (
        <div className="you-looks-section" role="alert" aria-live="polite">
          <p className="you-empty-body">{ownedError}</p>
          <button
            type="button"
            className="you-look-action you-look-action--ghost mt-3"
            onClick={() => setReloadTick((n) => n + 1)}
          >
            {COPY.tryAgain}
          </button>
        </div>
      ) : null}

      {draft ? (
        <section className="you-looks-section" aria-labelledby="you-in-progress-heading">
          <h2 id="you-in-progress-heading" className="you-kicker">In progress</h2>
          <article className="you-draft">
            {draft.imageSrc ? <ImgSlot src={draft.imageSrc} alt="" slotClassName="you-draft-photo" /> : null}
            <div className="you-draft-copy">
              <p className="you-draft-title">{draft.title.trim() || "Untitled draft"}</p>
              <p className="you-draft-meta">
                {draft.pins === 1 ? "1 pin" : `${draft.pins} pins`}
                {when ? ` · ${when}` : ""}
              </p>
              <Link to="/create" className="you-draft-edit">
                Edit
              </Link>
            </div>
          </article>
        </section>
      ) : null}

      {owned.unpublished.length > 0 ? (
        <section className="you-looks-section" aria-labelledby="you-unpublished-heading">
          <h2 id="you-unpublished-heading" className="you-kicker">Not published</h2>
          <ul className="you-draft-list">
            {owned.unpublished.map((look) => {
              const pins = look.tags.length;
              return (
                <li key={look.id}>
                  <article className="you-draft" data-look-id={look.id} data-look-state="unpublished">
                    {look.imageSrc ? (
                      <ImgSlot src={look.imageSrc} alt="" slotClassName="you-draft-photo" />
                    ) : (
                      <span className="you-draft-photo" aria-hidden />
                    )}
                    <div className="you-draft-copy">
                      <p className="you-draft-title">{look.title.trim() || "Untitled"}</p>
                      <p className="you-draft-meta">
                        {pins === 1 ? "1 pin" : `${pins} pins`} · Not published
                      </p>
                      <div className="you-draft-actions">
                        <Link
                          to="/looks/$lookId/edit"
                          params={{ lookId: look.id }}
                          className="you-look-action you-look-action--ghost"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          className="you-look-action you-look-action--primary"
                          disabled={Boolean(busyId)}
                          onClick={() => ask(look, "publish")}
                        >
                          Publish
                        </button>
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {owned.published.length > 0 ? <CreatorInsightsSummary phase={insights.phase} data={insights.data} /> : null}
      {owned.published.length > 0 ? (
        <section className="you-looks-section" aria-labelledby="you-published-heading">
          <h2 id="you-published-heading" className="you-kicker">Published</h2>
          <ul className="you-draft-list">
            {owned.published.map((look) => {
              const pins = look.tags.length;
              return (
                <li key={look.id}>
                  <article className="you-draft" data-look-id={look.id} data-look-state="published">
                    <Link to="/looks/$lookId" params={{ lookId: look.id }} className="shrink-0" aria-label={look.title.trim() || "View look"}>
                      {look.imageSrc ? (
                        <ImgSlot src={look.imageSrc} alt="" slotClassName="you-draft-photo" />
                      ) : (
                        <span className="you-draft-photo" aria-hidden />
                      )}
                    </Link>
                    <div className="you-draft-copy">
                      <p className="you-draft-title">
                        <Link to="/looks/$lookId" params={{ lookId: look.id }} className="you-draft-title-link">
                          {look.title.trim() || "Untitled"}
                        </Link>
                      </p>
                      <p className="you-draft-meta">
                        {pins === 1 ? "1 pin" : `${pins} pins`} · Published
                        {lookCountsLabel(insights.data, look.id) ? ` · ${lookCountsLabel(insights.data, look.id)}` : ""}
                      </p>
                      <div className="you-draft-actions">
                        <Link
                          to="/looks/$lookId/edit"
                          params={{ lookId: look.id }}
                          className="you-look-action you-look-action--ghost"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          className="you-look-action you-look-action--ghost"
                          disabled={Boolean(busyId)}
                          onClick={() => ask(look, "unpublish")}
                        >
                          Unpublish
                        </button>
                      </div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <LookVisibilityDialog
        open={confirm !== null}
        action={confirm?.action ?? "publish"}
        busy={Boolean(busyId)}
        onCancel={dismissConfirm}
        onConfirm={confirmVisibility}
      />
    </div>
  );
}

function ProfilePane({ user, onSignIn }: { user: AppUser | null; onSignIn: () => void }) {
  const isAdmin = useAdminStatus(user?.id) === "admin";
  if (!user) {
    return (
      <div className="you-empty">
        <p className="you-empty-title">Profile</p>
        <p className="you-empty-body">Sign in to keep a name on the looks you publish.</p>
        <button type="button" className="create-btn-primary you-sign-in" onClick={onSignIn}>
          Sign in
        </button>
        <ResetFeedTuning />
      </div>
    );
  }
  const name = user.displayName?.trim() || "You";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <div className="you-profile">
      <UsernameNotice />
      <span className="you-avatar" aria-hidden>
        {initials || "Y"}
      </span>
      <p className="you-profile-name">{name}</p>
      {user.primaryEmail ? <p className="you-profile-mail">{user.primaryEmail}</p> : null}
      <InstagramNudge />
      <Link to="/settings/profile" className="house-ghost">Edit profile</Link>
      {isAdmin ? (
        <Link to="/admin" className="you-admin">
          Admin
        </Link>
      ) : null}
      <button
        type="button"
        className="create-btn-ghost create-btn-draft you-sign-out"
        onClick={() => void signOut("/login")}
      >
        Sign out
      </button>
      <ResetFeedTuning />
    </div>
  );
}

function InstagramNudge() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    let cancel = false;
    void getMyAccount()
      .then((account) => {
        if (cancel || !account) return;
        setShow(account.publishedLookCount < 3 && !account.instagramHandle.trim());
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, []);
  if (!show) return null;
  return (
    <Link to="/settings/profile" className="you-ig-nudge">
      Connect Instagram
    </Link>
  );
}

function ResetFeedTuning() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="house-ghost you-reset" onClick={() => setOpen(true)}>
        Reset feed tuning
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[480px]">
          <DialogTitle>Reset your feed?</DialogTitle>
          <DialogDescription>Saves stay. The feed forgets what you asked to see less of.</DialogDescription>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className="house-primary"
              onClick={() => {
                resetFeedTuning();
                setOpen(false);
                toast.success("Feed tuning reset");
              }}
            >
              Reset
            </button>
            <button type="button" className="house-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function useSavedItems(userId: string | null): { looks: Look[]; loading: boolean } {
  const ids = useSavedLookIds();
  const looks = useLooksStore((s) => s.looks);
  const loading = useAccountSavedLoading(userId);
  return {
    looks: ids.map((id) => looks.find((look) => look.id === id)).filter((look): look is Look => Boolean(look)),
    loading,
  };
}

function useCreateDraft(): DraftCard | null {
  const [draft, setDraft] = useState<DraftCard | null>(null);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CREATE_DRAFT_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<Look>;
      const tags = Array.isArray(parsed.tags) ? parsed.tags : [];
      const imageSrc = typeof parsed.imageSrc === "string" ? parsed.imageSrc : "";
      const title = typeof parsed.title === "string" ? parsed.title : "";
      if (!imageSrc && !title && tags.length === 0) return;
      setDraft({
        title,
        imageSrc,
        pins: tags.length,
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
      });
    } catch {
      setDraft(null);
    }
  }, []);
  return draft;
}

function draftLabel(updatedAt: number): string {
  if (!updatedAt) return "";
  const day = 24 * 60 * 60 * 1000;
  const age = Date.now() - updatedAt;
  if (age < day) return "edited today";
  if (age < 2 * day) return "yesterday";
  return "";
}
