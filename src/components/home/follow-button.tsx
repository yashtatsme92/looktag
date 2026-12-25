import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AccountSheet } from "@/components/home/account-sheet";
import { authEnabled } from "@/lib/auth/client";
import { track } from "@/lib/analytics/runtime";
import { useCurrentUserState, useSettledSessionAction } from "@/lib/auth/use-current-user";
import { useAccountLibrary } from "@/lib/account/library";
import { CREATOR_FOLLOWS_KEY, omitSelfFollow, readStoredIds, toggleStoredId, viewerCanFollow, writeStoredIds } from "@/lib/home/follows";
import { takePendingFollow } from "@/lib/home/pending-follow";
import { changeCreatorFollow, type FollowCountChange } from "@/lib/home/profile-follow";

export function FollowButton({
  creatorId,
  name,
  variant = "text-ink",
  onSheetChange,
  onFollowCountChange,
}: {
  creatorId: string;
  name: string;
  /** text-light: white on a photo. text-ink: ink on paper. profile: filled, then a ghost once following. */
  variant?: "text-light" | "text-ink" | "profile" | "storefront";
  onSheetChange?: (open: boolean) => void;
  onFollowCountChange?: FollowCountChange;
}) {
  const { user } = useCurrentUserState();
  const runSettled = useSettledSessionAction();
  const [ids, setIds] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const accountCreators = useAccountLibrary((s) => s.creators);
  const accountReady = useAccountLibrary((s) => s.status === "ready" && s.userId === user?.id);
  useEffect(() => {
    onSheetChange?.(sheet);
  }, [sheet, onSheetChange]);
  const self = !viewerCanFollow(user?.id, creatorId);
  useEffect(() => {
    if (authEnabled && user?.id) return;
    const stored = readStoredIds(CREATOR_FOLLOWS_KEY);
    if (user?.id && user.id === creatorId) {
      const next = omitSelfFollow(stored, user.id);
      if (next.length !== stored.length) writeStoredIds(CREATOR_FOLLOWS_KEY, next);
      return;
    }
    setIds(stored);
  }, [creatorId, user?.id]);
  const followAccount = useCallback((userId: string, resumed = false) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    void (async () => {
      let library = useAccountLibrary.getState();
      if (library.userId !== userId || library.status !== "ready") {
        await library.reload(userId);
        library = useAccountLibrary.getState();
        if (library.userId !== userId || library.status !== "ready") return;
      }
      const wasFollowing = library.creators.includes(creatorId);
      if (resumed && wasFollowing) return;
      try {
        const result = await changeCreatorFollow(wasFollowing, resumed, () => library.toggleCreator(creatorId), onFollowCountChange);
        track(result ? "creator_followed" : "creator_unfollowed");
        toast.success(result ? `Following ${name}` : `Unfollowed ${name}`);
      } catch { /* the library reports failures */ }
    })()
      .catch(() => undefined)
      .finally(() => {
        busyRef.current = false;
        setBusy(false);
      });
  }, [creatorId, name, onFollowCountChange]);
  useEffect(() => {
    if (!authEnabled || !user?.id || !accountReady || !takePendingFollow(creatorId)) return;
    if (!viewerCanFollow(user.id, creatorId) || accountCreators.includes(creatorId)) return;
    track("auth_action_resumed", { source: "follow" });
    followAccount(user.id, true);
  }, [accountCreators, accountReady, creatorId, followAccount, user?.id]);
  if (self) return null;
  const on = authEnabled && user ? accountCreators.includes(creatorId) : ids.includes(creatorId);
  const label = on ? "Following ✓" : "Follow";
  const className =
    variant === "profile" || variant === "storefront"
      ? on || variant === "storefront"
        ? "follow-profile follow-profile-ghost"
        : "follow-profile follow-profile-filled"
      : variant === "text-light"
        ? "follow-text follow-text-light"
        : "follow-text follow-text-ink";
  function click() {
    if (!viewerCanFollow(user?.id, creatorId)) return;
    runSettled((sessionUser) => {
      if (!viewerCanFollow(sessionUser?.id, creatorId)) return;
      if (authEnabled && !sessionUser) {
        setSheet(true);
        return;
      }
      if (authEnabled && sessionUser) {
        followAccount(sessionUser.id);
        return;
      }
      const next = toggleStoredId(ids, creatorId);
      writeStoredIds(CREATOR_FOLLOWS_KEY, next);
      setIds(next);
      track(next.includes(creatorId) ? "creator_followed" : "creator_unfollowed");
      toast.success(next.includes(creatorId) ? `Following ${name}` : `Unfollowed ${name}`);
    });
  }
  return (
    <>
      <button type="button" className={className} onClick={click} disabled={busy}>
        {label}
      </button>
      <AccountSheet
        open={sheet}
        onOpenChange={setSheet}
        intent="follow"
        pendingFollow={creatorId}
        title="Sign in to follow"
        description="Follow stays on this creator. Cancel returns here."
        primary="Continue with email"
        secondary="Cancel"
      />
    </>
  );
}
