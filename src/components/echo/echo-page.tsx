import { useState } from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { HangtagIcon } from "@/components/home/hangtag-icon";
import { ImgSlot, lookPhotoProps } from "@/components/ds/img-slot";
import { SkeletonGrid } from "@/components/ds/skeleton";
import { AccountSheet } from "@/components/home/account-sheet";
import { FEED_GRID_SIZES } from "@/lib/media/feed-image";
import { shouldUseHistoryBack } from "@/lib/nav/back";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUserState, useSettledSessionAction } from "@/lib/auth/use-current-user";
import { toggleLookSave, useSavedLookIds } from "@/lib/account/library";
import { useResumePendingSave } from "@/lib/looks/use-pending-save";
import type { EchoLookCard, EchoResult } from "@/lib/echo/types";

function sparseHeading(count: number): string {
  if (count === 1) return "One echo so far";
  if (count === 2) return "Two echoes so far";
  if (count === 3) return "Three echoes so far";
  return "Few looks like this yet";
}

export function EchoPageView({ result }: { result: EchoResult }) {
  const { source, matches, isSparse, isEmpty, whyThese, house } = result;
  const navigate = useNavigate();
  const router = useRouter();
  const { user } = useCurrentUserState();
  const runSettled = useSettledSessionAction();
  useResumePendingSave(Boolean(user));
  const savedIds = useSavedLookIds();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingSaveId, setPendingSaveId] = useState<string | null>(null);
  const title = source.title || "this look";

  function goBack() {
    if (typeof window !== "undefined" && shouldUseHistoryBack(window.history.state)) {
      router.history.back();
      return;
    }
    void navigate({ to: "/looks/$lookId", params: { lookId: source.id } });
  }

  function save(look: EchoLookCard) {
    runSettled((sessionUser) => {
      if (authEnabled && !sessionUser) {
        setPendingSaveId(look.id);
        setSheetOpen(true);
        return;
      }
      void toggleLookSave(sessionUser, look.id)
        .then((saved) => {
          if (saved === "guest") return;
          toast.success(saved ? "Saved" : "Removed from wardrobe");
        })
        .catch(() => undefined);
    });
  }

  const houseCta = house ? (
    <Link to="/houses/$labelId" params={{ labelId: house.id }} className="house-primary echo-page-cta">
      Explore {house.name}
    </Link>
  ) : (
    <Link to="/" className="house-primary echo-page-cta">
      Back to Looks
    </Link>
  );

  return (
    <div className="echo-page" data-echo-page={source.id}>
      <div className="echo-page-inner">
      <div className="echo-page-bar">
        <button type="button" className="echo-page-back" aria-label="Back" onClick={goBack}>
          <ChevronLeft className="size-5" strokeWidth={1.75} />
          <span className="echo-page-back-label">Back</span>
        </button>
        <Link
          to="/looks/$lookId"
          params={{ lookId: source.id }}
          className="echo-page-thumb"
          aria-label={`Open ${title}`}
        >
          <ImgSlot {...lookPhotoProps(source, { sizes: "72px" })} alt="" slotClassName="img-slot-fill" />
        </Link>
        <div className="echo-page-copy">
          <p className="echo-page-kicker">Echoing{source.creatorHandle ? ` · @${source.creatorHandle}` : ""}</p>
          <h1 className="echo-page-title" aria-label={`More like ${title}`}>
            {title}
          </h1>
          <p className="echo-page-why">{whyThese}</p>
        </div>
        <Link to="/looks/$lookId" params={{ lookId: source.id }} className="house-ghost echo-page-view">
          View look
        </Link>
      </div>

      {isEmpty ? (
        <section className="echo-page-card" aria-live="polite">
          <p className="echo-page-card-kicker">No close matches</p>
          <h2>Few looks like this yet</h2>
          <p>We only echo looks that share pieces, a House, or a close mood with {title}. We won't pad this page with unrelated looks.</p>
          <div className="echo-page-card-actions">
            {houseCta}
            {house ? (
              <Link to="/" className="house-ghost echo-page-cta">
                Back to Looks
              </Link>
            ) : null}
          </div>
        </section>
      ) : (
        <>
          <ul className="echo-page-grid">
            {matches.map((match) => {
              const saved = savedIds.includes(match.look.id);
              return (
                <li key={match.look.id} className="echo-page-tile" data-look-id={match.look.id}>
                  <Link
                    to="/looks/$lookId"
                    params={{ lookId: match.look.id }}
                    className="echo-page-tile-hit"
                    aria-label={match.look.title || "Look"}
                  >
                    <ImgSlot {...lookPhotoProps(match.look, { sizes: FEED_GRID_SIZES })} alt="" slotClassName="img-slot-fill" />
                  </Link>
                  <button
                    type="button"
                    className="echo-page-save"
                    aria-label={saved ? "Remove saved look" : "Save look"}
                    aria-pressed={saved}
                    onClick={() => save(match.look)}
                  >
                    <HangtagIcon className="size-5" filled={saved} />
                  </button>
                  {match.why ? <p className="echo-page-tile-why">{match.why}</p> : null}
                </li>
              );
            })}
          </ul>
          {isSparse ? (
            <section className="echo-page-card" aria-live="polite">
              <p className="echo-page-card-kicker">Sparse match</p>
              <h2>{sparseHeading(matches.length)}</h2>
              <p>
                Only looks sharing {house ? `${house.name} pieces` : "pieces"} or a close mood meet the match bar. More will
                appear here as creators post.
              </p>
              <div className="echo-page-card-actions">
                {houseCta}
                {house ? (
                  <Link to="/" className="house-ghost echo-page-cta">
                    Back to Looks
                  </Link>
                ) : null}
              </div>
            </section>
          ) : null}
        </>
      )}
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

export function EchoPageSkeleton() {
  return (
    <div className="echo-page" aria-busy="true">
      <div className="echo-page-inner">
        <div className="echo-page-bar" />
        <SkeletonGrid count={6} captions={false} />
      </div>
    </div>
  );
}

export function echoSparseCopy(count: number): string {
  return sparseHeading(count);
}
