import { Link } from "@tanstack/react-router";
import type { Ref } from "react";
import { EchoRefine } from "@/components/home/echo-refine";
import { ImgSlot } from "@/components/ds/img-slot";
import { SkeletonGrid } from "@/components/ds/skeleton";
import { echoKicker, echoLaneAnnouncement, pieceLine } from "@/lib/home/echo";
import type { Look } from "@/lib/looks/types";

/**
 * The More like this lane under a look. Nothing covers the photo.
 * Loading uses the shared skeleton grid, only after the delay primitive says so.
 */
export function EchoLaneSection({
  anchor,
  looks,
  trail,
  onTrail,
  trailOn,
  phase,
  panelRef,
  headingRef,
  onOpenLook,
}: {
  anchor: Look;
  looks: readonly Look[];
  trail: readonly string[];
  onTrail: (next: string[]) => void;
  trailOn: boolean;
  phase: "waiting" | "skeleton" | "ready" | "error";
  panelRef?: Ref<HTMLElement>;
  headingRef?: Ref<HTMLHeadingElement>;
  onOpenLook?: () => void;
}) {
  const title = anchor.title || "this look";
  return (
    <section ref={panelRef} className="echo-lane-panel" aria-label="More like this" data-echo-lane="" data-anchor-moods={(anchor.moods ?? []).join(" ")}>
      <p className="echo-lane-kicker">More like this</p>
      <h2 ref={headingRef} tabIndex={-1} className="echo-lane-from">
        From {title}
      </h2>
      {trailOn ? (
        <EchoRefine title={title} trail={trail} onTrail={onTrail} />
      ) : (
        <p className="echo-live" aria-live="polite">
          {echoLaneAnnouncement(title, [])}
        </p>
      )}
      {phase === "skeleton" ? (
        <SkeletonGrid count={4} captions />
      ) : (
        <div className="echo-lane-grid">
          {looks.map((item) => (
            <article key={item.id} className="wide-tile echo-tile" data-look-id={item.id} data-moods={(item.moods ?? []).join(" ")}>
              <Link
                to="/looks/$lookId"
                params={{ lookId: item.id }}
                search={{}}
                className="wide-tile-hit"
                aria-label={item.title || "Look"}
                onClick={onOpenLook}
              >
                <ImgSlot src={item.imageSrc} alt="" slotClassName="img-slot-fill" />
              </Link>
              <div className="wide-tile-cap">
                <p className="wide-kicker">{echoKicker(item)}</p>
                <h3>{item.title || "Untitled look"}</h3>
                <div className="wide-tile-row">
                  <span>{pieceLine(item)}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
