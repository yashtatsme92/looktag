import { useRef, useState } from "react";
import { MAX_LOOK_PHOTOS } from "@/lib/looks/gallery";
import type { DraftPhoto } from "@/lib/looks/gallery-client";

type Cover = { imageSrc: string; label?: string };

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
  const inputRef = useRef<HTMLInputElement>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const total = 1 + extras.length;
  const full = total >= MAX_LOOK_PHOTOS;
  const dragKey = useRef<string | null>(null);

  function requestCover(key: string) {
    if (pinCount > 0) setAsk(key);
    else onSetCover(key, "move");
  }

  return (
    <div className="photo-strip" data-count={total}>
      <div className="photo-strip-hd">
        <p className="photo-strip-count">
          {total} of {MAX_LOOK_PHOTOS}
        </p>
      </div>
      <div className="photo-strip-row" role="list">
        <div className="photo-strip-tile is-cover" role="listitem">
          <img src={cover.imageSrc} alt="Cover" />
          <span className="photo-strip-badge">Cover</span>
        </div>
        {extras.map((photo, index) => (
          <div
            key={photo.key}
            className="photo-strip-tile"
            role="listitem"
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
            <img src={photo.imageSrc} alt="" />
            {progress?.[photo.key] != null ? (
              <span className="photo-strip-progress">{progress[photo.key]}%</span>
            ) : null}
            <div className="photo-strip-actions">
              <button type="button" aria-label="Move photo left" disabled={index === 0} onClick={() => onMove(index, index - 1)}>
                ‹
              </button>
              <button type="button" aria-label="Move photo right" disabled={index === extras.length - 1} onClick={() => onMove(index, index + 1)}>
                ›
              </button>
              <button type="button" onClick={() => requestCover(photo.key)}>
                Set as cover
              </button>
              <button type="button" aria-label="Remove photo" onClick={() => onRemove(photo.key)}>
                ×
              </button>
            </div>
          </div>
        ))}
        {full ? null : (
          <button type="button" className="photo-strip-add" onClick={() => inputRef.current?.click()} disabled={full}>
            + Add photo
          </button>
        )}
      </div>
      <input
        ref={inputRef}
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
      {ask ? (
        <div className="photo-cover-sheet" role="dialog" aria-modal="true" aria-label="Pins are placed on your current cover.">
          <p>Pins are placed on your current cover.</p>
          <button type="button" className="photo-cover-primary" onClick={() => { onSetCover(ask, "move"); setAsk(null); }}>
            Move pins
          </button>
          <button type="button" onClick={() => { onSetCover(ask, "clear"); setAsk(null); }}>
            Clear pins
          </button>
          <button type="button" onClick={() => setAsk(null)}>
            Cancel
          </button>
        </div>
      ) : null}
    </div>
  );
}
