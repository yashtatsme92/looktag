import { shopOutHref } from "@/lib/looks/shop-out";
import { CreatorLink } from "@/components/looks/creator-link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { describeLook } from "@/lib/geo/describe";
import { createPortal } from "react-dom";
import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { ConsentLookStrip } from "@/components/consent/consent-ui";
import { ChevronLeft, Radio, Share2 } from "lucide-react";
import { toast } from "sonner";
import { AccountSheet } from "@/components/home/account-sheet";
import { HangtagIcon } from "@/components/home/hangtag-icon";
import { LookGallery } from "@/components/looks/look-gallery";
import { EchoLaneSection } from "@/components/looks/echo-lane-section";
import { escapeClosesLane, useLookEcho } from "@/components/looks/use-look-echo";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUserState, useSettledSessionAction } from "@/lib/auth/use-current-user";
import { echoKicker, forYouOrder, pieceLine, recordEchoActivation } from "@/lib/home/echo";
import { FEED_LESS_KEY, readStoredIds } from "@/lib/home/follows";
import { useEchoLane } from "@/lib/home/use-echo-lane";
import { refineLane } from "@/lib/home/engagement";
import { markEditOpenedFromLook, shouldUseHistoryBack } from "@/lib/nav/back";
import { StyleViewLink, useStylePin } from "@/components/labels/style-pin-note";
import { FollowButton } from "@/components/home/follow-button";
import { hostFromUrl, recordOutboundShopClick, recordPinTap, acceptPinTap, type FunnelUserState } from "@/lib/looks/funnel";
import { shareChannel } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/runtime";
import { visualShopTarget } from "@/lib/looks/offers";
import { retailerLabel } from "@/lib/looks/retailers";
import { toggleLookSave, useSavedLookIds } from "@/lib/account/library";
import { useResumePendingSave } from "@/lib/looks/use-pending-save";
import { LookShopSheet } from "@/components/looks/look-shop-sheet";
import { FitNoteLine } from "@/components/looks/fit-note";
import { ShareSheet } from "@/components/looks/share-sheet";
import { LookReportAction } from "@/components/ugc/look-report-action";
import { PieceThumb } from "@/components/looks/piece-thumb";
import { SkeletonOfferRow } from "@/components/ds/skeleton";
import { copyShareUrl, lookShareUrl, shareUsesSheet } from "@/lib/looks/share";
import { useLooksStore } from "@/lib/looks/store";
import { useSettingsStore } from "@/lib/settings/store";
import type { Look, ProductTag } from "@/lib/looks/types";
import { useDelayedLoad } from "@/lib/loading/delayed-load";
import { settleLoad } from "@/lib/loading/test-delay";
import { useOverlay } from "@/lib/overlay/use-overlay";
import { chromeLayout } from "@/lib/pwa/use-wide-layout";
import { cn } from "@/lib/utils";
import { recordPieceSaves, trackPieceTap } from "@/lib/looks/piece-tracking";

export function WideLook({
  look,
  userState,
  canEdit = false,
}: {
  look: Look;
  userState?: FunnelUserState;
  canEdit?: boolean;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const looks = useLooksStore((s) => s.looks);
  const { user } = useCurrentUserState();
  const runSettled = useSettledSessionAction();
  useResumePendingSave(Boolean(user));
  const savedIds = useSavedLookIds();
  const saved = savedIds.includes(look.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [slide, setSlide] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [followOpen, setFollowOpen] = useState(false);
  const [shareSheet, setShareSheet] = useState(() =>
    typeof window === "undefined"
      ? true
      : shareUsesSheet(window.innerWidth, document.documentElement.classList.contains("native-app")),
  );
  const pathname = useRouterState({ select: (state) => state.location.href });

  useLayoutEffect(() => {
    const sync = () => {
      setShareSheet(shareUsesSheet(window.innerWidth, document.documentElement.classList.contains("native-app")));
    };
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);


  const feedSavesOn = useSettingsStore((s) => s.feedSaves);
  const feedFreshOn = useSettingsStore((s) => s.feedFresh);
  const freshWindow = useSettingsStore((s) => s.feedFreshWindow);
  const feedTrailOn = useSettingsStore((s) => s.feedEchoTrail);
  const echoUi = useLookEcho(look.id);
  const [now] = useState(() => Date.now());
  const deck = useMemo(() => looks.filter((item) => item.imageSrc), [looks]);
  const forYou = useMemo(
    () => forYouOrder(deck, { lessIds: readStoredIds(FEED_LESS_KEY), savedIds, savesOn: feedSavesOn, freshOn: feedFreshOn, now, freshWindow }),
    [deck, feedFreshOn, feedSavesOn, freshWindow, now, savedIds],
  );
  const ranked = useEchoLane(look, deck, forYou, { enabled: echoUi.open, limit: 8 });
  const refined = useMemo(() => echoUi.trail.reduce((list, chip) => refineLane(list, chip), ranked), [echoUi.trail, ranked]);
  const shopLoad = useDelayedLoad(() => settleLoad(look.tags), {
    cacheKey: `shop-panel:${look.id}:${look.tags.map((tag) => tag.id).join(",")}`,
  });
  const echoLoad = useDelayedLoad(() => (echoUi.open ? settleLoad(refined) : Promise.resolve(refined)), {
    cacheKey: `echo-detail:${look.id}:${echoUi.open ? echoUi.trail.join("|") : "closed"}`,
    trackScroll: false,
  });

  const [shopSheetOpen, setShopSheetOpen] = useState(false);
  const [restoreShopFocus, setRestoreShopFocus] = useState(true);
  const pinTapAt = useRef(0);
  const shareRef = useRef<HTMLDivElement>(null);
  const shareBtnRef = useRef<HTMLButtonElement>(null);

  useOverlay(shareOpen && !shareSheet, shareRef, () => setShareOpen(false), {
    returnTo: () => shareBtnRef.current,
  });

  useEffect(() => {
    setShareOpen(false);
  }, [look.id, pathname, shareSheet]);

  useEffect(() => {
    if (!shareOpen) return;
    if (sheetOpen || shopSheetOpen || followOpen || selectedId) setShareOpen(false);
  }, [shareOpen, sheetOpen, shopSheetOpen, followOpen, selectedId]);

  useEffect(() => {
    if (!shareOpen || shareSheet) return;
    function onPointer(event: MouseEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (shareRef.current?.contains(target) || shareBtnRef.current?.contains(target)) return;
      setShareOpen(false);
    }
    document.addEventListener("click", onPointer);
    return () => document.removeEventListener("click", onPointer);
  }, [shareOpen, shareSheet]);

  function selectPin(id: string | null) {
    setShareOpen(false);
    setSelectedId(id);
    if (!id) return;
    setRestoreShopFocus(false);
    setShopSheetOpen(true);
    const now = Date.now();
    if (!acceptPinTap(pinTapAt.current, now)) return;
    pinTapAt.current = now;
    openShopSheet();
    setRestoreShopFocus(false);
    recordPinTap({
      chrome: chromeLayout(),
      lookId: look.id,
      tagId: id,
      userState,
    });
    const piece = look.tags.find((tag) => tag.id === id);
    trackPieceTap(look, piece);
  }

  function stepSpotlight(direction: 1 | -1) {
    if (look.tags.length < 2 || !selectedId) return;
    const at = look.tags.findIndex((tag) => tag.id === selectedId);
    if (at < 0) return;
    const next = (at + direction + look.tags.length) % look.tags.length;
    setSelectedId(look.tags[next]!.id);
  }

  function startEcho() {
    recordEchoActivation(look);
    track("echo_used");
    echoUi.openLane();
  }

  const closeEchoRef = useRef(echoUi.closeLane);
  closeEchoRef.current = echoUi.closeLane;
  useEffect(() => {
    if (!echoUi.open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!escapeClosesLane(event)) return;
      event.preventDefault();
      closeEchoRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [echoUi.open]);

  function openShop(tag: ProductTag, source: "piece_shop" | "shop_look") {
    const target = visualShopTarget(tag);
    if (!target?.url) return false;
    // "noopener" in the features string makes window.open return null even when it worked, so detach the opener by hand.
    const win = window.open(shopOutHref(look.id, tag.id, "look_page", target.url) ?? target.url, "_blank");
    if (win) win.opener = null;
    if (!win) return false;
    recordOutboundShopClick({
      chrome: chromeLayout(),
      lookId: look.id,
      offerCount: 1,
      retailerId: target.retailerId,
      source,
      tagId: tag.id,
      urlHost: hostFromUrl(target.url),
      userState,
    });
    return true;
  }

  function shopPiece(tag: ProductTag) {
    if (!visualShopTarget(tag)?.url) {
      toast.message("No close match yet");
      return;
    }
    if (!openShop(tag, "piece_shop")) toast.message("Allow pop-ups to open the shop");
  }

  function save() {
    runSettled((sessionUser) => {
      if (authEnabled && !sessionUser) {
        setShareOpen(false);
        setSheetOpen(true);
        return;
      }
      void toggleLookSave(sessionUser, look.id)
        .then((next) => {
          if (next === "guest") return;
          track(next ? "look_saved" : "look_unsaved");
          if (next) recordPieceSaves(look);
          toast.success(next ? "Saved" : "Removed from wardrobe");
        })
        .catch(() => undefined);
    });
  }

  async function share() {
    const url = lookShareUrl(look.id);
    const result = await copyShareUrl(url, "look");
    track("look_shared", { channel: shareChannel(result) });
    if (result === "copied") toast.success("Link copied");
    else toast.message("Share this look", { description: url });
    setShareOpen(false);
  }

  function openShare() {
    setSelectedId(null);
    setShopSheetOpen(false);
    setSheetOpen(false);
    setShareOpen(true);
  }

  function openShopSheet() {
    setShareOpen(false);
    setRestoreShopFocus(true);
    setShopSheetOpen(true);
    track("shop_sheet_opened", { look_id: look.id });
  }

  return (
    <div className="wide-look">
      <div className="wide-wrap">
        <div className="wide-lookbar">
          <button
            type="button"
            className="wide-btn wide-btn-ghost"
            aria-label="Back"
            onClick={() => {
              if (echoUi.open) {
                if (typeof window !== "undefined" && shouldUseHistoryBack(window.history.state)) {
                  router.history.back();
                  return;
                }
                void navigate({ to: "/", resetScroll: true });
                return;
              }
              if (typeof window !== "undefined" && shouldUseHistoryBack(window.history.state)) {
                router.history.back();
                return;
              }
              void navigate({ to: "/" });
            }}
          >
            <ChevronLeft className="size-4" />
            Back
          </button>
          <ConsentLookStrip />
        </div>
        <div className="wide-split">
          <LookGallery
            look={look}
            frame="wide"
            sizes="(min-width: 1024px) 40vw, 50vw"
            selectedId={selectedId}
            onSelect={selectPin}
            onStepPin={stepSpotlight}
            onSlide={setSlide}
            onHiddenPieces={() => openShopSheet()}
            fit="cover"
            className="wide-plate-canvas"
          />
          <aside className="wide-panel" aria-label="Shop">
            <div className="wide-panel-hd">
              {look.creditText ? <p className="text-xs text-muted-foreground">{look.creditText}</p> : null}
              <span className="echo-kicker-row">
                {look.userId ? (
                  <CreatorLink userId={look.userId} handle={look.creatorHandle} className="wide-kicker wide-kicker-link">
                    {echoKicker(look)}
                  </CreatorLink>
                ) : (
                  <p className="wide-kicker">{echoKicker(look)}</p>
                )}
                {look.userId ? (
                  <FollowButton
                    creatorId={look.userId}
                    name={look.creator || "this creator"}
                    variant="text-ink"
                    onSheetChange={(open) => {
                      if (open) setShareOpen(false);
                      setFollowOpen(open);
                    }}
                  />
                ) : null}
              </span>
              <h1>{look.title || "Untitled look"}</h1>
              <div className="wide-acts">
                <button
                  type="button"
                  className={cn("wide-btn wide-btn-sq wide-btn-ghost", saved && "is-saved")}
                  aria-label={saved ? "Remove saved look" : "Save"}
                  aria-pressed={saved}
                  onClick={save}
                >
                  <HangtagIcon className="size-5" filled={saved} />
                </button>
                <button type="button" className="wide-btn wide-btn-ghost" ref={echoUi.echoRef} aria-expanded={echoUi.open} onClick={startEcho}>
                  <Radio className="size-4" />
                  Echo
                </button>
                <button
                  type="button"
                  className="wide-btn wide-btn-sq wide-btn-ghost"
                  aria-label="Share"
                  aria-expanded={shareOpen}
                  ref={shareBtnRef}
                  onClick={() => {
                    if (shareSheet) {
                      openShare();
                      return;
                    }
                    setShareOpen((open) => !open);
                  }}
                >
                  <Share2 className="size-5" />
                </button>
                {canEdit ? (
                  <Link
                    to="/looks/$lookId/edit"
                    params={{ lookId: look.id }}
                    className="wide-btn wide-btn-ghost"
                    onClick={() => markEditOpenedFromLook(look.id)}
                  >
                    Edit
                  </Link>
                ) : null}
              </div>
              {shareOpen && !shareSheet
                ? createPortal(
                    <div
                      ref={shareRef}
                      className="wide-share"
                      role="dialog"
                      aria-modal="true"
                      aria-label="Share"
                      tabIndex={-1}
                      data-overlay-root=""
                    >
                      <p className="wide-kicker">Share this look</p>
                      <button type="button" className="wide-btn wide-btn-primary wide-btn-block" onClick={() => void share()}>
                        Copy link
                      </button>
                      <button type="button" className="wide-btn wide-btn-ghost wide-btn-block" onClick={() => setShareOpen(false)}>
                        Close
                      </button>
                    </div>,
                    document.body,
                  )
                : null}
            </div>
            <div
              className="wide-panel-bd"
              aria-busy={shopLoad.phase === "skeleton" || shopLoad.phase === "waiting" ? true : undefined}
            >
              <div className="wide-sech">
                <h2>Shop this look</h2>
                <span>{pieceLine(look) || "No pieces"}</span>
              </div>
              {slide > 0 ? <p className="look-gallery-note">Pins are on the cover.</p> : null}
              {shopLoad.phase === "error" ? (
                <p className="wide-prt">No close match yet</p>
              ) : shopLoad.phase === "skeleton" ? (
                look.tags.map((tag) => <SkeletonOfferRow key={tag.id} />)
              ) : (
                look.tags.map((tag, index) => (
                <WidePieceRow
                  key={tag.id}
                  tag={tag}
                  index={index}
                  lookSrc={look.imageSrc}
                  selected={tag.id === selectedId}
                  onToggle={() => setSelectedId(tag.id === selectedId ? null : tag.id)}
                  onShop={() => shopPiece(tag)}
                />
                ))
              )}
              <p className="geo-summary">
                {describeLook({
                  title: look.title,
                  caption: look.caption,
                  creator: look.creator,
                  pieces: look.tags,
                  categories: look.moods,
                })}
              </p>
              <LookReportAction look={look} />
            </div>
            <div className="wide-panel-ft">
              <button type="button" className="wide-btn wide-btn-ghost wide-btn-block" onClick={() => (look.tags.length ? openShopSheet() : toast.message("No pieces on this look yet"))}>
                Shop whole look
              </button>
            </div>
          </aside>
        </div>

        <ShareSheet
          open={shareOpen && shareSheet}
          onClose={() => setShareOpen(false)}
          title={look.title}
          text={look.caption || `${look.title} on Looktag`}
          url={lookShareUrl(look.id)}
          returnTo={() => shareBtnRef.current}
        />

        <LookShopSheet
          tags={look.tags}
          open={shopSheetOpen}
          onClose={() => setShopSheetOpen(false)}
          onShopPiece={shopPiece}
          lookSrc={look.imageSrc}
          selectedId={selectedId}
          restoreFocus={restoreShopFocus}
        />

        {echoUi.open ? (
          <EchoLaneSection
            anchor={look}
            looks={refined}
            trail={echoUi.trail}
            onTrail={echoUi.setTrail}
            trailOn={feedTrailOn}
            phase={echoLoad.phase === "skeleton" ? "skeleton" : "ready"}
            panelRef={echoUi.panelRef}
            headingRef={echoUi.headingRef}
            onOpenLook={echoUi.rememberLaneScroll}
          />
        ) : null}
      </div>
      <AccountSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        intent="save"
        pendingSave={look.id}
        title="Sign in to save"
        description=""
        primary="Continue with email"
        secondary="Cancel"
      />
    </div>
  );
}

/** One piece in the desktop panel. A Style-linked pin shows the Style name and House, with a ghost View Style beside Shop. */
function WidePieceRow({
  tag,
  index,
  lookSrc,
  selected,
  onToggle,
  onShop,
}: {
  tag: ProductTag;
  index: number;
  lookSrc: string;
  selected: boolean;
  onToggle: () => void;
  onShop: () => void;
}) {
  const stylePin = useStylePin(tag.styleId);
  const target = visualShopTarget(tag);
  const pieceName = tag.name || "Piece";
  return (
    <div className={cn("wide-prow", selected && "is-on")}>
      <button
        type="button"
        className="wide-prow-hit"
        aria-label={`Spotlight piece ${index + 1}, ${pieceName}`}
        onClick={onToggle}
      >
        <span className="wide-pn">{index + 1}</span>
        <PieceThumb lookSrc={lookSrc} x={tag.x} y={tag.y} className="wide-pth" />
        <span className="wide-ptx">
          <span className="wide-pnm">{stylePin ? stylePin.styleName : pieceName}</span>
          <span className="wide-prt">
            {stylePin ? stylePin.houseName : target ? retailerLabel(tag) : "No close match yet"}
          </span>
          <FitNoteLine note={tag.fitNote} className="wide-prt" />
        </span>
      </button>
      <div className="wide-prow-acts">
        {target ? (
          <button
            type="button"
            className="wide-btn wide-btn-primary"
            aria-label={`Shop ${pieceName}`}
            onClick={onShop}
          >
            Shop
          </button>
        ) : null}
        {stylePin ? <StyleViewLink pin={stylePin} /> : null}
      </div>
    </div>
  );
}
