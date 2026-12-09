import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { HangtagIcon } from "@/components/home/hangtag-icon";
import { AccountSheet } from "@/components/home/account-sheet";
import { ImgSlot } from "@/components/ds/img-slot";
import { Skeleton, SkeletonGrid } from "@/components/ds/skeleton";
import { toast } from "sonner";
import { COPY } from "@/lib/errors/copy";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { signOut } from "@/lib/auth/client";
import type { AppUser } from "@/lib/auth/use-current-user";
import { useAdminStatus } from "@/lib/admin/admin-status";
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

type YouPane = "saved" | "drafts" | "profile";

type DraftCard = {
  title: string;
  imageSrc: string;
  pins: number;
  updatedAt: number;
};

export function YouHome({ user }: { user: AppUser | null }) {
  const [pane, setPane] = useState<YouPane>("saved");
  const [sheetOpen, setSheetOpen] = useState(false);
  const saved = useSavedItems(user?.id ?? null);
  const draft = useCreateDraft();
  const guest = !user;
  const { openChoices, analyticsOn } = useConsent();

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
            onClick={() => setPane(id)}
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
      {pane === "drafts" ? <DraftsPane draft={draft} /> : null}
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

function DraftsPane({ draft }: { draft: DraftCard | null }) {
  const draftLoad = useCachedLoad(draft, draft ? `you:draft:${draft.updatedAt}` : "you:draft:empty");
  if (draftLoad.skeleton) {
    return (
      <div className="you-drafts" aria-busy="true">
        <Skeleton className="skeleton-draft-row" />
        <Skeleton className="skeleton-draft-row" />
      </div>
    );
  }
  if (!draft) {
    return (
      <div className="you-empty">
        <p className="you-empty-title">In progress</p>
        <p className="you-empty-body">A look you start on Create stays here until you publish.</p>
      </div>
    );
  }
  const when = draftLabel(draft.updatedAt);
  return (
    <div className="you-drafts">
      <p className="you-kicker">In progress</p>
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
