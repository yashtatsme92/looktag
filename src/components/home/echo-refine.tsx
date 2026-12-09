import { ChevronLeft } from "lucide-react";
import { echoLaneAnnouncement } from "@/lib/home/echo";
import { ECHO_TRAIL_CHIPS, pushTrail } from "@/lib/home/engagement";

/** Square ghost refine chips, a plain trail, and Back one step. Hidden pieces stay out when the trail is off. */
export function EchoRefine({
  title,
  trail,
  onTrail,
}: {
  title: string;
  trail: readonly string[];
  onTrail: (next: string[]) => void;
}) {
  return (
    <div className="echo-refine-block">
      <div className="echo-refine" role="group" aria-label="Refine">
        {ECHO_TRAIL_CHIPS.map((chip) => (
          <button
            type="button"
            key={chip}
            className="echo-chip"
            aria-pressed={trail.includes(chip)}
            onClick={() => onTrail(pushTrail(trail, chip))}
          >
            {chip}
          </button>
        ))}
      </div>
      {trail.length > 0 ? <p className="echo-trail">{trail.join(" · ")}</p> : null}
      {trail.length > 0 ? (
        <button type="button" className="echo-chip-back" aria-label="Back one step" onClick={() => onTrail(trail.slice(0, -1))}>
          <ChevronLeft className="size-5" aria-hidden />
        </button>
      ) : null}
      <p className="echo-live" aria-live="polite">
        {echoLaneAnnouncement(title, trail)}
      </p>
    </div>
  );
}
