import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_LOOK_PHOTOS } from "@/lib/looks/gallery";
import type { DraftPhoto } from "@/lib/looks/gallery-client";

type Cover = { imageSrc: string; label?: string };

/** Explicit selection: the cover tile is its own state, never a fallback to the first extra. */
const COVER = "cover";

export function PhotoStrip({
  cover,
  extras,
  progress,
  pinCount,
  onAdd,
  onRemove,
  onMove,
  onSetCover,
}: {
  cover: Cover;
  extras: DraftPhoto[];
  progress?: Record<string, number | null | undefined>;
  pinCount: number;
  onAdd: (files: FileList | null) => void;
  onRemove: (key: string) => void;
  onMove: (from: number, to: number) => void;
  onSetCover: (key: string, pins: "move" | "clear") => void;
}) {
  const inputId = useId();
  const [ask, setAsk] = useState<string | null>(null);
  // null = untouched: the first extra is active so its actions are one tap away.
  const [selected, setSelected] = useState<string | null>(null);
  const total = 1 + extras.length;
  const full = total >= MAX_LOOK_PHOTOS;
  const dragKey = useRef<string | null>(null);
  const coverSelected = extras.length === 0 || selected === COVER;
  const activeKey = coverSelected
    ? null
    : extras.some((photo) => photo.key === selected)
      ? selected
      : extras[0]?.key ?? null;
  const activeIndex = extras.findIndex((photo) => photo.key === activeKey);
  const active = activeIndex >= 0 ? extras[activeIndex] : null;
  // With one extra ("2 of 6") there is nothing to reorder; Set as cover handles the swap.
  const showArrows = extras.length > 1;

  function requestCover(key: string) {
    if (pinCount > 0) setAsk(key);
    else onSetCover(key, "move");
  }

  function choose(key: string, pins: "move" | "clear") {
    setAsk(null);
    setSelected(null);
    onSetCover(key, pins);
  }

  return (
    <div className="photo-strip" data-count={total} data-selected={activeKey == null ? COVER : "extra"}>
      <div className="photo-strip-hd">
        <p className="photo-strip-count">
          {total} of {MAX_LOOK_PHOTOS}
        </p>
      </div>
      <div className="photo-strip-row" role="list">
        <button
          type="button"
          className="photo-strip-tile is-cover"
          role="listitem"
          data-on={activeKey == null ? "true" : "false"}
          aria-pressed={activeKey == null}
          aria-label="Cover"
          onClick={() => setSelected(COVER)}
        >
          <img src={cover.imageSrc} alt="" />
          <span className="photo-strip-badge">Cover</span>
        </button>
        {extras.map((photo, index) => (
          <div
            key={photo.key}
            className="photo-strip-tile"
            role="listitem"
            data-on={photo.key === activeKey ? "true" : "false"}
            draggable
            onDragStart={() => {
              dragKey.current = photo.key;
            }}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => {
              const fromKey = dragKey.current;
              dragKey.current = null;
              if (!fromKey || fromKey === photo.key) return;
              const fromIndex = extras.findIndex((item) => item.key === fromKey);
              if (fromIndex < 0 || fromIndex === index) return;
              onMove(fromIndex, index);
            }}
          >
            <button type="button" className="photo-strip-pick" aria-pressed={photo.key === activeKey} aria-label={`Photo ${index + 2}`} onClick={() => setSelected(photo.key)}>
              <img src={photo.imageSrc} alt="" />
            </button>
            {progress?.[photo.key] != null ? (
              <span className="photo-strip-progress">{progress[photo.key]}%</span>
            ) : null}
          </div>
        ))}
        {full ? null : (
          // A <label> opens the picker from the tap itself, which iOS Safari allows
          // where a scripted input.click() on a visually hidden input can be ignored.
          <label className="photo-strip-add" htmlFor={inputId}>
            + Add photo
          </label>
        )}
      </div>
      {active ? (
        <div className="photo-strip-bar" role="group" aria-label="Selected photo">
          {showArrows ? (
            <>
              <button type="button" aria-label="Move photo left" disabled={activeIndex <= 0} onClick={() => onMove(activeIndex, activeIndex - 1)}>
                ‹
              </button>
              <button type="button" aria-label="Move photo right" disabled={activeIndex >= extras.length - 1} onClick={() => onMove(activeIndex, activeIndex + 1)}>
                ›
              </button>
            </>
          ) : null}
          <button type="button" onClick={() => requestCover(active.key)}>
            Set as cover
          </button>
          <button type="button" aria-label="Remove photo" onClick={() => onRemove(active.key)}>
            ×
          </button>
        </div>
      ) : null}
      <input
        id={inputId}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        aria-label="Add photo"
        onChange={(event) => {
          onAdd(event.target.files);
          event.currentTarget.value = "";
        }}
      />
      {ask && typeof document !== "undefined"
        ? createPortal(
            // Portalled to <body> and fixed, so the sticky Continue dock (z-index 2) never covers it.
            <div
              className="photo-cover-scrim"
              onClick={(event) => {
                if (event.target === event.currentTarget) setAsk(null);
              }}
            >
              <div
                className="photo-cover-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Pins are placed on your current cover."
                onKeyDown={(event) => {
                  if (event.key === "Escape") setAsk(null);
                }}
              >
                <p>Pins are placed on your current cover.</p>
                <button type="button" className="photo-cover-primary" autoFocus onClick={() => choose(ask, "move")}>
                  Move pins
                </button>
                <button type="button" onClick={() => choose(ask, "clear")}>
                  Clear pins
                </button>
                <button type="button" onClick={() => setAsk(null)}>
                  Cancel
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
