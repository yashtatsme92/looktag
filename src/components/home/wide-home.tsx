import { CreatorLink } from "@/components/looks/creator-link";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Radio } from "lucide-react";
import { toast } from "sonner";
import { AccountSheet } from "@/components/home/account-sheet";
import { BecauseRow, RunRow, ShowLess } from "@/components/home/feed-modules";
import { FollowButton } from "@/components/home/follow-button";
import { FollowingHouseTile } from "@/components/home/following-card";
import { HangtagIcon } from "@/components/home/hangtag-icon";
import { EchoRefine } from "@/components/home/echo-refine";
import { FeedLoadError } from "@/components/ds/feed-error";
import { FeedTabs } from "@/components/ds/feed-tabs";
import { FadeLayer, useStaggerIn } from "@/components/ds/fade-layer";
import { ImgSlot, lookPhotoProps } from "@/components/ds/img-slot";
import { FEED_GRID_SIZES, FEED_LEAD_SIZES } from "@/lib/media/feed-image";
import { SkeletonGrid } from "@/components/ds/skeleton";
import { followingSkeletonCount } from "@/lib/loading/grid";
import { StyleFrame } from "@/components/labels/style-frame";
import { beatLabel, creatorRun, ECHO_FROM_KEY, echoKicker, echoLaneAnnouncement, forYouOrder, formatHomeEchoHash, parseHomeEchoHash, recordEchoActivation, pieceLine } from "@/lib/home/echo";
import { track } from "@/lib/analytics/runtime";
import { recordPieceSaves } from "@/lib/looks/piece-tracking";
import { useEchoLane } from "@/lib/home/use-echo-lane";
import {
  becauseYouSaved,
  freshDivider,
  freshDividerAt,
  followingHouseCards,
  followingLooks,
  mixFollowing,
  parseMoodRun,
  pickWeeklyDrop,
  refineLane,
  styleCardAfterDrop,
} from "@/lib/home/engagement";
import {
  CREATOR_FOLLOWS_KEY,
  FEED_LESS_KEY,
  FOLLOWING_SEEN_KEY,
  HOUSE_FOLLOWS_KEY,
  consumeFreshVisit,
  omitSelfFollow,
  readStoredIds,
  writeStoredIds,
} from "@/lib/home/follows";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUserState, useSettledSessionAction } from "@/lib/auth/use-current-user";
import { toggleLookSave, useAccountLibrary, useSavedLookIds } from "@/lib/account/library";
import { loadingCache } from "@/lib/loading/cache";
import { useDelayedLoad } from "@/lib/loading/delayed-load";
import { settleLoad } from "@/lib/loading/test-delay";
import { listFashionCollections, listFashionLabels, listFashionStyles } from "@/lib/labels/api";
import { pickFeedStyle, type FashionCollection, type FashionLabel, type FashionStyle } from "@/lib/labels/model";
import { SEED_COLLECTIONS, SEED_LABELS, SEED_STYLES } from "@/lib/labels/seed";
import { useResumePendingSave } from "@/lib/looks/use-pending-save";
import type { Look } from "@/lib/looks/types";
import { useSettingsStore } from "@/lib/settings/store";
import { cn } from "@/lib/utils";

type WideMode = "feed" | "lane" | "creator" | "following";

export function WideHome({ looks, initialTab = "feed" }: { looks: Look[]; initialTab?: "feed" | "following" }) {
  const navigate = useNavigate();
  const hash = useRouterState({ select: (state) => state.location.hash });
  const deck = useMemo(() => looks.filter((look) => look.imageSrc), [looks]);
  const [mode, setMode] = useState<WideMode>(initialTab === "following" ? "following" : "feed");
  const [followRetry, setFollowRetry] = useState(0);
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingSaveId, setPendingSaveId] = useState<string | null>(null);
  const [labels, setLabels] = useState<FashionLabel[]>(SEED_LABELS);
  const [styles, setStyles] = useState<FashionStyle[]>(SEED_STYLES);
  const [collections, setCollections] = useState<FashionCollection[]>(SEED_COLLECTIONS);
  const [followed, setFollowed] = useState<string[]>([]);
  const [houseFollows, setHouseFollows] = useState<string[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const [trail, setTrail] = useState<string[]>([]);
  useEffect(() => {
    if (parseHomeEchoHash(hash)) return;
    setMode((current) => (current === "lane" || current === "creator" ? current : initialTab === "following" ? "following" : "feed"));
  }, [hash, initialTab]);
  useEffect(() => {
    const parsed = parseHomeEchoHash(hash);
    if (parsed) {
      setMode("lane");
      if (parsed.lookId) setAnchorId(parsed.lookId);
      setTrail(parsed.trail);
      return;
    }
    setMode((current) => (current === "lane" ? (initialTab === "following" ? "following" : "feed") : current));
    setTrail([]);
  }, [hash, initialTab]);
  const [lessIds, setLessIds] = useState<string[]>([]);
  const [returning, setReturning] = useState(false);
  const [now] = useState(() => Date.now());
  const housesOn = useSettingsStore((s) => s.labelsEnabled);
  const feedDropOn = useSettingsStore((s) => s.feedDrop);
  const feedStyleOn = useSettingsStore((s) => s.feedStyleCards);
  const feedFollowOn = useSettingsStore((s) => s.feedFollow);
  const feedTrailOn = useSettingsStore((s) => s.feedEchoTrail);
  const feedFreshOn = useSettingsStore((s) => s.feedFresh);
  const feedRunsOn = useSettingsStore((s) => s.feedRuns);
  const feedSavesOn = useSettingsStore((s) => s.feedSaves);
  const freshWindow = useSettingsStore((s) => s.feedFreshWindow);
  const becauseEvery = useSettingsStore((s) => s.feedBecauseEvery);
  const runEvery = useSettingsStore((s) => s.feedRunEvery);
  const runTitle = useSettingsStore((s) => s.feedRunTitle);
  const runIds = useSettingsStore((s) => s.feedRunIds);
  const { user } = useCurrentUserState();
  const runSettled = useSettledSessionAction();
  useResumePendingSave(Boolean(user));
  const savedIds = useSavedLookIds();
  const accountCreators = useAccountLibrary((s) => s.creators);
  const accountHouses = useAccountLibrary((s) => s.houses);
  const accountReady = useAccountLibrary((s) => s.status === "ready" && s.userId === user?.id);

  useEffect(() => {
    let alive = true;
    void listFashionLabels()
      .then((rows) => {
        if (alive) setLabels(rows);
      })
      .catch(() => {
        if (alive) setLabels([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!housesOn) return;
    let alive = true;
    void listFashionStyles()
      .then((rows) => {
        if (alive) setStyles(rows);
      })
      .catch(() => undefined);
    void listFashionCollections()
      .then((rows) => {
        if (alive) setCollections(rows);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [housesOn]);

  useEffect(() => {
    if (authEnabled && user?.id) {
      if (accountReady) {
        setFollowed(omitSelfFollow(accountCreators, user.id));
        setHouseFollows(accountHouses);
      }
    } else {
      const stored = readStoredIds(CREATOR_FOLLOWS_KEY);
      const next = omitSelfFollow(stored, user?.id);
      if (user?.id && next.length !== stored.length) writeStoredIds(CREATOR_FOLLOWS_KEY, next);
      setFollowed(next);
      setHouseFollows(readStoredIds(HOUSE_FOLLOWS_KEY));
    }
    setSeen(readStoredIds(FOLLOWING_SEEN_KEY));
    setLessIds(readStoredIds(FEED_LESS_KEY));
  }, [accountCreators, accountHouses, accountReady, mode, user?.id]);

  useEffect(() => {
    if (!user || !feedFreshOn) return;
    setReturning(consumeFreshVisit());
  }, [feedFreshOn, user]);

  useEffect(() => {
    if (deck.length === 0) return;
    let from: string | null = null;
    try {
      from = sessionStorage.getItem(ECHO_FROM_KEY);
      if (from) sessionStorage.removeItem(ECHO_FROM_KEY);
    } catch {
      return;
    }
    if (!from || !deck.some((look) => look.id === from)) return;
    setAnchorId(from);
    setMode("lane");
  }, [deck]);

  const tuned = useMemo(
    () => forYouOrder(deck, { lessIds, savedIds, savesOn: feedSavesOn, freshOn: feedFreshOn, now, freshWindow }),
    [deck, feedFreshOn, feedSavesOn, freshWindow, lessIds, now, savedIds],
  );
  const anchor = (mode === "feed" ? tuned : deck).find((look) => look.id === anchorId) ?? (mode === "feed" ? tuned[0] : deck[0]);
  const echoLane = useEchoLane(anchor, deck, tuned, { enabled: mode === "lane", limit: 4 });
  const followingLoad = useDelayedLoad(
    () =>
      mode === "following"
        ? settleLoad(Promise.all([listFashionLabels(), listFashionCollections(), listFashionStyles()]))
        : Promise.resolve(null),
    { cacheKey: mode === "following" ? `feed:wide:following:${followRetry}` : "feed:wide:following:idle" },
  );
  const laneLoad = useDelayedLoad(
    () => (mode === "lane" ? settleLoad(echoLane) : Promise.resolve(echoLane)),
    { cacheKey: mode === "lane" && anchor ? `echo:wide:${anchor.id}:${trail.join("|")}` : "echo:wide:idle" },
  );
  useDelayedLoad(() => Promise.resolve(deck.length), { cacheKey: "feed:wide" });
  const plates = useMemo(() => {
    if (!anchor) return [];
    if (mode === "following") return followingLooks(deck, followed);
    if (mode === "lane") {
      return trail.reduce((list, chip) => refineLane(list, chip), echoLane);
    }
    if (mode === "creator") return creatorRun(anchor, deck).filter((look) => look.id !== anchor.id);
    return tuned.slice(1);
  }, [anchor, deck, echoLane, followed, mode, trail, tuned]);

  const houseCards = useMemo(
    () => (mode === "following" ? followingHouseCards(labels, collections, styles, houseFollows) : []),
    [collections, houseFollows, labels, mode, styles],
  );
  const followMix = useMemo(
    () => (mode === "following" ? mixFollowing(plates, houseCards) : []),
    [houseCards, mode, plates],
  );

  const followPlaceholder = followingSkeletonCount(followMix.length);
  const followSkeleton =
    mode === "following" && followingLoad.phase === "skeleton" && followPlaceholder > 0;
  const followError = mode === "following" && followingLoad.phase === "error";
  const followWaiting = mode === "following" && followingLoad.phase === "waiting";
  const showFollowing = mode === "following" && !followSkeleton && followingLoad.phase !== "error";
  const laneSkeleton = mode === "lane" && laneLoad.phase === "skeleton";
  const staggerRef = useStaggerIn(`${mode}:${followingLoad.phase}:${laneLoad.phase}`);
  const gridKey = `${mode}:${followSkeleton ? "s" : followError ? "e" : "c"}:${laneSkeleton ? "l" : "t"}`;

  if (!anchor) return null;

  const beat = mode === "feed" ? deck.map((look) => beatLabel(look)).find(Boolean) : null;
  const tiles = beat && mode === "feed" ? plates : plates;
  const drop = housesOn && feedDropOn && mode === "feed" ? pickWeeklyDrop(labels, collections, styles) : null;
  const feedStyle = housesOn && feedStyleOn && mode === "feed" ? pickFeedStyle(styles, labels) : null;
  const styleAt = feedStyle ? styleCardAfterDrop(deck.length, drop ? 3 : null) : null;
  const unseen = followingLooks(deck, followed).filter((look) => !seen.includes(look.id)).length;
  const dividerCopy = freshDivider({
    signedIn: Boolean(user),
    returning,
    freshCount: tuned.filter((look) => look.createdAt >= now - (freshWindow === "24h" ? 86400000 : freshWindow === "7d" ? 7 * 86400000 : 3 * 86400000)).length,
  });
  const dividerAt = dividerCopy && feedFreshOn ? freshDividerAt(tuned, now, freshWindow) : null;
  const because = feedSavesOn && user && savedIds.length > 0 ? becauseYouSaved(tuned, savedIds) : [];
  const run = feedRunsOn ? parseMoodRun(runTitle, runIds) : null;
  const runLooks = run ? run.lookIds.map((id) => deck.find((look) => look.id === id)).filter((look): look is Look => Boolean(look)) : [];

  function save(look: Look) {
    runSettled((sessionUser) => {
      if (authEnabled && !sessionUser) {
        setPendingSaveId(look.id);
        setSheetOpen(true);
        return;
      }
      void toggleLookSave(sessionUser, look.id)
        .then((saved) => {
          if (saved === "guest") return;
          track(saved ? "look_saved" : "look_unsaved");
          if (saved) recordPieceSaves(look);
          toast.success(saved ? "Saved" : "Removed from wardrobe");
        })
        .catch(() => undefined);
    });
  }

  function echo(look: Look) {
    recordEchoActivation(look);
    track("echo_used");
    setTrail([]);
    setAnchorId(look.id);
    setMode("lane");
    void navigate({ to: "/", hash: formatHomeEchoHash(look.id), resetScroll: false });
  }

  function onTrail(next: string[]) {
    setTrail(next);
    if (!anchor) return;
    void navigate({ to: "/", hash: formatHomeEchoHash(anchor.id, next), replace: true, resetScroll: false });
  }

  function clearEchoHash() {
    if (parseHomeEchoHash(hash)) void navigate({ to: "/", hash: "", resetScroll: false });
  }

  function openFollowing() {
    if (mode !== "following") track("feed_view_switched", { to: "following" });
    const ids = followingLooks(deck, followed).map((look) => look.id);
    const next = [...new Set([...readStoredIds(FOLLOWING_SEEN_KEY), ...ids])];
    writeStoredIds(FOLLOWING_SEEN_KEY, next);
    setSeen(next);
    setMode("following");
    setAnchorId(null);
    void navigate({ to: "/", search: { tab: "following" }, hash: "", replace: true, resetScroll: false });
  }

  const heading =
    mode === "lane" ? "More like this" : mode === "creator" ? anchor.creator || "This creator" : mode === "following" ? "Following" : "For you";

  return (
    <div className="wide-home">
      <div className="wide-wrap">
        <header className="wide-pagehd">
          <h1>{heading}</h1>
          <div className="wide-pagehd-side">
            {feedFollowOn && (mode === "feed" || mode === "following") ? (
              <FeedTabs
                variant="wide"
                mode={mode === "following" ? "following" : "feed"}
                unseen={unseen}
                onFeed={() => {
                  if (mode !== "feed") track("feed_view_switched", { to: "for_you" });
                  setTrail([]);
                  setMode("feed");
                  setAnchorId(null);
                  void navigate({ to: "/", search: {}, hash: "", replace: true, resetScroll: false });
                }}
                onFollowing={openFollowing}
              />
            ) : null}
            {mode === "lane" || mode === "creator" ? (
              <button
                type="button"
                className="wide-houses"
                onClick={() => {
                  track("feed_view_switched", { to: "for_you" });
                  setTrail([]);
                  setMode("feed");
                  setAnchorId(null);
                  clearEchoHash();
                }}
              >
                For you
              </button>
            ) : null}
          </div>
        </header>

        {mode === "lane" && feedTrailOn ? (
          <EchoRefine title={anchor.title || "this look"} trail={trail} onTrail={onTrail} />
        ) : mode === "lane" ? (
          <p className="echo-live" aria-live="polite">
            {echoLaneAnnouncement(anchor.title || "")}
          </p>
        ) : null}

        {mode === "following" ? null : (
          <>
        <DesktopLead
          look={anchor}
          kicker={echoKicker(anchor)}
          saved={savedIds.includes(anchor.id)}
          onSave={() => save(anchor)}
          onEcho={() => echo(anchor)}
          follow={feedFollowOn && mode === "feed" ? anchor.userId : ""}
        />
        <TabletLead
          look={anchor}
          kicker={echoKicker(anchor)}
          saved={savedIds.includes(anchor.id)}
          onSave={() => save(anchor)}
          onEcho={() => echo(anchor)}
          follow={feedFollowOn && mode === "feed" ? anchor.userId : ""}
        />
          </>
        )}

        <FadeLayer stateKey={gridKey}>
        <div ref={staggerRef} className={cn("wide-grid", (mode === "lane" || showFollowing) && "echo-lane echo-stagger", followWaiting && "is-loading-old")}>
          {followSkeleton || laneSkeleton ? (
            <SkeletonGrid count={followSkeleton ? followPlaceholder : 8} lead={!followSkeleton} captions />
          ) : followError ? (
            <FeedLoadError
              onRetry={() => {
                loadingCache.delete(`feed:wide:following:${followRetry}`);
                setFollowRetry((n) => n + 1);
              }}
            />
          ) : showFollowing ? (
            followMix.map((item) =>
              item.kind === "house" ? (
                <FollowingHouseTile key={`${item.card.kind}-${item.card.id}`} card={item.card} />
              ) : (
                <Tile
                  key={item.look.id}
                  look={item.look}
                  kicker={echoKicker(item.look)}
                  saved={savedIds.includes(item.look.id)}
                  onSave={() => save(item.look)}
                  beatAfter={false}
                  beat=""
                />
              ),
            )
          ) : mode === "following" ? null : tiles.flatMap((look, index) => {
            const nodes = [];
            if (drop && index === 1 && mode === "feed") {
              nodes.push(
                <Link
                  key="weekly-drop"
                  to="/houses/$labelId/$collectionId"
                  params={{ labelId: drop.houseId, collectionId: drop.lineSlug }}
                  className="wide-tile wide-drop"
                >
                  <ImgSlot src={drop.imageSrc} alt="" still slotClassName="img-slot-fill" />
                  <div className="wide-tile-cap">
                    <p className="wide-kicker">This week's drop</p>
                    <h3>{drop.lineName}</h3>
                    <span className="house-ghost">View Line</span>
                  </div>
                </Link>,
              );
            }
            if (styleAt != null && styleAt - 1 === index && feedStyle && mode === "feed") {
              const slug = feedStyle.style.collectionSlug || feedStyle.style.collectionId;
              nodes.push(
                <StyleFrame
                  key={feedStyle.style.id}
                  style={feedStyle.style}
                  houseName={feedStyle.houseName}
                  lineSlug={slug}
                />,
              );
            }
            if (mode === "feed" && because.length > 0 && index === becauseEvery - 2) {
              nodes.push(<BecauseRow key="because-saved" looks={because} />);
            }
            if (mode === "feed" && runLooks.length >= 5 && index === runEvery - 2) {
              nodes.push(<RunRow key="feed-run" title={run?.title || "Run"} looks={runLooks} />);
            }
            nodes.push(
              <Tile
                key={look.id}
                look={look}
                kicker={echoKicker(look)}
                saved={savedIds.includes(look.id)}
                onSave={() => save(look)}
                beatAfter={Boolean(beat) && mode === "feed" && index === 3}
                beat={beat ?? ""}
                fresh={dividerAt === index + 1}
                less={feedSavesOn && mode === "feed"}
                onLess={setLessIds}
                lane={mode === "lane"}
              />,
            );
            return nodes;
          })}
          {beat && mode === "feed" && tiles.length < 4 ? (
            <div className="wide-beat">
              <p>From the edit</p>
              <p>{beat}</p>
            </div>
          ) : null}
        </div>
        </FadeLayer>
        {mode === "following" ? (
          <div className="echo-end echo-end-ink">
            <p>That's everything from who you follow.</p>
            <button type="button" className="house-ghost" onClick={() => {
              track("feed_view_switched", { to: "for_you" });
              setMode("feed");
              void navigate({ to: "/", search: {}, hash: "", replace: true, resetScroll: false });
            }}>
              Back to For you
            </button>
          </div>
        ) : null}
      </div>
      <AccountSheet
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) setPendingSaveId(null);
        }}
        intent="save"
        pendingSave={pendingSaveId ?? undefined}
        title="Sign in to save"
        description=""
        primary="Continue with email"
        secondary="Cancel"
      />
    </div>
  );
}

function DesktopLead({
  look,
  kicker,
  saved,
  onSave,
  onEcho,
  follow,
}: {
  look: Look;
  kicker: string;
  saved: boolean;
  onSave: () => void;
  onEcho: () => void;
  follow: string;
}) {
  return (
    <div className="wide-leadrow">
      <div className="wide-lead-photo">
        <Link to="/looks/$lookId" params={{ lookId: look.id }} aria-label={look.title || "Look"}>
          <ImgSlot {...lookPhotoProps(look, { sizes: FEED_LEAD_SIZES, priority: true })} alt="" still slotClassName="img-slot-fill" />
        </Link>
      </div>
      <div className="wide-lead-copy">
        <Kicker text={kicker} creatorId={look.userId} creatorHandle={look.creatorHandle} follow={follow} />
        <h2>{look.title || "Untitled look"}</h2>
        <span className="wide-rule" />
        {pieceLine(look) ? <p className="wide-meta">{pieceLine(look)}</p> : null}
        <div className="wide-acts">
          <button type="button" className="wide-btn wide-btn-ghost" aria-label="Echo" onClick={onEcho}>
            <Radio className="size-4" />
            Echo
          </button>
          <SaveButton saved={saved} onSave={onSave} ghost />
        </div>
        <p className="wide-hint">Echo pulls more looks like this one.</p>
      </div>
    </div>
  );
}

function TabletLead({
  look,
  kicker,
  saved,
  onSave,
  onEcho,
  follow,
}: {
  look: Look;
  kicker: string;
  saved: boolean;
  onSave: () => void;
  onEcho: () => void;
  follow: string;
}) {
  return (
    <article className="wide-leadcard">
      <Link to="/looks/$lookId" params={{ lookId: look.id }} className="wide-tile-hit" aria-label={look.title || "Look"}>
        <ImgSlot {...lookPhotoProps(look, { sizes: FEED_LEAD_SIZES, priority: true })} alt="" still slotClassName="img-slot-fill" />
      </Link>
      <span className="wide-peel" aria-hidden />
      <div className="wide-tile-cap wide-leadcard-cap">
        <Kicker text={kicker} creatorId={look.userId} creatorHandle={look.creatorHandle} light follow={follow} />
        <h2>{look.title || "Untitled look"}</h2>
        <span className="wide-rule wide-rule-light" />
        <div className="wide-tile-row">
          <span>{pieceLine(look)}</span>
          <div className="wide-acts">
            <button type="button" className="wide-btn wide-btn-sq wide-btn-onphoto-sq" aria-label="Echo" onClick={onEcho}>
              <Radio className="size-4" />
            </button>
            <SaveButton saved={saved} onSave={onSave} onPhoto />
          </div>
        </div>
      </div>
    </article>
  );
}

function Tile({
  look,
  kicker,
  saved,
  onSave,
  beatAfter,
  beat,
  fresh = false,
  less = false,
  onLess,
  lane = false,
}: {
  look: Look;
  kicker: string;
  saved: boolean;
  onSave: () => void;
  beatAfter: boolean;
  beat: string;
  fresh?: boolean;
  less?: boolean;
  onLess?: (ids: string[]) => void;
  lane?: boolean;
}) {
  return (
    <>
      <article className={cn("wide-tile", lane && "echo-tile")}>
        <Link to="/looks/$lookId" params={{ lookId: look.id }} className="wide-tile-hit" aria-label={look.title || "Look"}>
          <ImgSlot {...lookPhotoProps(look, { sizes: FEED_GRID_SIZES })} alt="" slotClassName="img-slot-fill" />
        </Link>
        <div className="wide-tile-cap">
          {fresh ? <p className="echo-fresh echo-fresh-ink">New since your last visit</p> : null}
          <p className="wide-kicker">{kicker}</p>
          <h3>{look.title || "Untitled look"}</h3>
          <div className="wide-tile-row">
            <span>{pieceLine(look)}</span>
            <SaveButton saved={saved} onSave={onSave} onPhoto />
          </div>
          {less ? <ShowLess lookId={look.id} onChange={onLess} /> : null}
        </div>
      </article>
      {beatAfter ? (
        <div className="wide-beat">
          <p>From the edit</p>
          <p>{beat}</p>
        </div>
      ) : null}
    </>
  );
}

function Kicker({ text, creatorId, creatorHandle, light = false, follow = "" }: { text: string; creatorId: string; creatorHandle?: string; light?: boolean; follow?: string }) {
  const parts = text.split(" · ");
  const followBtn = follow ? (
    <FollowButton creatorId={follow} name={text || "this creator"} variant={light ? "text-light" : "text-ink"} />
  ) : null;
  if (parts.length < 2) {
    return (
      <span className="echo-kicker-row">
        <p className={cn("wide-kicker", light && "wide-kicker-light")}>
          <CreatorLink userId={creatorId} handle={creatorHandle} className="wide-kicker-link">
            {text}
          </CreatorLink>
        </p>
        {followBtn}
      </span>
    );
  }
  return (
    <span className="echo-kicker-row">
      <p className={cn("wide-kicker", light && "wide-kicker-light")}>
        {parts[0]}
        {" · "}
        <CreatorLink userId={creatorId} handle={creatorHandle} className="wide-kicker-link">
          {parts.slice(1).join(" · ")}
        </CreatorLink>
      </p>
      {followBtn}
    </span>
  );
}

function SaveButton({
  saved,
  onSave,
  onPhoto = false,
  ghost = false,
}: {
  saved: boolean;
  onSave: () => void;
  onPhoto?: boolean;
  ghost?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn("wide-btn wide-btn-sq", onPhoto && "wide-btn-onphoto-sq", ghost && "wide-btn-ghost", saved && "is-saved")}
      aria-label={saved ? "Remove saved look" : "Save"}
      aria-pressed={saved}
      onClick={onSave}
    >
      <HangtagIcon className="size-5" filled={saved} />
    </button>
  );
}
