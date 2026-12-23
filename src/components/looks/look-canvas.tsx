import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { ImagePlus } from "lucide-react";
import { formatSrcSet, type LookImages } from "@/lib/looks/image-variants";
import { TagPin } from "@/components/looks/tag-pin";
import { PhotoPlaceholder } from "@/components/ds/photo-placeholder";
import {
  inFrame,
  nudgePinInside,
  pinInCrop,
} from "@/lib/looks/pin-map";
import { centeredCrop, visibleCrop, type CropRect } from "@/lib/looks/crop";
import type { ProductTag } from "@/lib/looks/types";
import { cn } from "@/lib/utils";

const PIN_RADIUS_PX = 16;
const PIN_DOT_RADIUS_PX = 14;

type LookCanvasProps = {
  imageSrc: string;
  title: string;
  tags: ProductTag[];
  selectedId?: string | null;
  editable?: boolean;
  showTags?: boolean;
  onSelect?: (id: string | null) => void;
  onAddTag?: (x: number, y: number) => void;
  onMoveTag?: (id: string, x: number, y: number) => void;
  onPickImage?: () => void;
  className?: string;
  fit?: "natural" | "cover" | "fill";
  onImageTap?: () => void;
  /** Phone create opens the piece card on a tap, not on the drag that starts a move. */
  selectOnTap?: boolean;
  crop?: CropRect;
  baked?: boolean;
  images?: LookImages;
  sizes?: string;
  /** Opens the whole-look shop when some pins sit outside the crop or under the tab bar. */
  onHiddenPieces?: () => void;
  /** Fires when the photo's natural size is known, so Create can unlock pins. */
  onPhotoReady?: (ready: boolean) => void;
  /** Visible crop window V once the photo and frame are measured. */
  onVisibleCrop?: (crop: CropRect | null) => void;
};

export function LookCanvas({
  imageSrc,
  title,
  tags,
  selectedId,
  editable,
  showTags = true,
  onSelect,
  onAddTag,
  onMoveTag,
  onPickImage,
  className,
  fit = "natural",
  onImageTap,
  selectOnTap,
  crop,
  baked = false,
  images,
  sizes = "(min-width: 1024px) 40vw, (min-width: 768px) 50vw, 100vw",
  onHiddenPieces,
  onPhotoReady,
  onVisibleCrop,
}: LookCanvasProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; moved: boolean } | null>(null);
  const framePointerDown = useRef(false);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [frame, setFrame] = useState<{ w: number; h: number } | null>(null);
  const [maxPinY, setMaxPinY] = useState(100);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const imageBroken = Boolean(imageSrc) && brokenSrc === imageSrc;
  const cropped = fit !== "natural";
  const photoReady = Boolean(natural && natural.w > 0 && natural.h > 0);
  const avifSrcSet = images ? formatSrcSet(images, "avif") : "";
  const webpSrcSet = images ? formatSrcSet(images, "webp") : "";
  const jpegSrcSet = images ? formatSrcSet(images, "jpeg") : "";

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const update = () => {
      const nav = document.querySelector<HTMLElement>("nav.tab-bar");
      const rect = el.getBoundingClientRect();
      const navRect = nav?.getBoundingClientRect();
      if (!navRect || navRect.height <= 0 || rect.height <= 0) {
        setMaxPinY(100);
        return;
      }
      const limit = ((navRect.top - rect.top - PIN_RADIUS_PX) / rect.height) * 100;
      const maxVisibleY = !editable && window.innerWidth < 768 ? 98 : 100;
      setMaxPinY(Math.round(Math.min(maxVisibleY, limit) * 2) / 2);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [editable, imageSrc, frame?.h]);

  useEffect(() => {
    setNatural(null);
    setBrokenSrc(null);
    const el = frameRef.current;
    if (!el) return;
    const read = () => {
      const rect = el.getBoundingClientRect();
      setFrame({ w: rect.width, h: rect.height });
    };
    read();
    const img = el.querySelector("img");
    const mark = () => {
      if (!img) return;
      if (img.complete && img.naturalWidth === 0) {
        setBrokenSrc(imageSrc);
        return;
      }
      if (img.naturalWidth && img.naturalHeight) {
        setBrokenSrc((current) => (current === imageSrc ? null : current));
        setNatural({ w: img.naturalWidth, h: img.naturalHeight });
      }
    };
    mark();
    img?.addEventListener("error", mark);
    img?.addEventListener("load", mark);
    const later = window.setTimeout(mark, 250);
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => {
      window.clearTimeout(later);
      img?.removeEventListener("error", mark);
      img?.removeEventListener("load", mark);
      ro.disconnect();
    };
  }, [imageSrc]);

  const cropWindow =
    cropped && !baked && natural && frame && frame.w > 0 && frame.h > 0
      ? visibleCrop(
          crop ?? centeredCrop(natural.w, natural.h),
          natural.w,
          natural.h,
          frame.w,
          frame.h,
        )
      : null;

  const placementReady = photoReady && (!cropped || baked || Boolean(cropWindow));
  const visibleCropKey = cropWindow
    ? `${cropWindow.x},${cropWindow.y},${cropWindow.w},${cropWindow.h}`
    : "";

  useEffect(() => {
    onPhotoReady?.(photoReady);
  }, [photoReady, onPhotoReady]);

  useEffect(() => {
    onVisibleCrop?.(cropWindow);
    // cropWindow is rebuilt each render; visibleCropKey tracks its values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleCropKey, onVisibleCrop]);

  const imageStyle =
    cropWindow && frame
      ? {
          width: `${(100 / cropWindow.w).toFixed(5)}%`,
          height: `${(100 / cropWindow.h).toFixed(5)}%`,
          left: `${((-cropWindow.x / cropWindow.w) * 100).toFixed(5)}%`,
          top: `${((-cropWindow.y / cropWindow.h) * 100).toFixed(5)}%`,
          right: "auto",
          bottom: "auto",
          maxWidth: "none",
          objectFit: "cover" as const,
        }
      : undefined;

  function pointToFramePercent(clientX: number, clientY: number) {
    const node = frameRef.current;
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    if (x < 0 || x > 100 || y < 0 || y > 100) return null;
    return { x, y };
  }

  function pointToImagePercent(clientX: number, clientY: number) {
    const framePoint = pointToFramePercent(clientX, clientY);
    if (!framePoint) return null;
    if (cropped && !baked) {
      if (!cropWindow) return null;
      return {
        x: cropWindow.x * 100 + (framePoint.x / 100) * cropWindow.w * 100,
        y: cropWindow.y * 100 + (framePoint.y / 100) * cropWindow.h * 100,
      };
    }
    return framePoint;
  }

  function handleFrameClick(event: MouseEvent<HTMLDivElement>) {
    const startedOnFrame = framePointerDown.current;
    framePointerDown.current = false;
    if (!startedOnFrame) return;
    if (!editable || !imageSrc || !placementReady) return;
    if (dragRef.current?.moved) return;
    const point = pointToImagePercent(event.clientX, event.clientY);
    if (!point) return;
    onAddTag?.(point.x, point.y);
  }

  function handlePinPointerDown(id: string, event: PointerEvent<HTMLButtonElement>) {
    if (!editable || !placementReady) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { id, moved: false };

    const onMove = (moveEvent: globalThis.PointerEvent) => {
      const point = pointToImagePercent(moveEvent.clientX, moveEvent.clientY);
      if (!point || !dragRef.current) return;
      dragRef.current.moved = true;
      onMoveTag?.(id, point.x, point.y);
    };
    const onUp = () => {
      const moved = dragRef.current?.moved ?? false;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (selectOnTap && moved) {
        const stop = (event: Event) => {
          event.stopPropagation();
          event.preventDefault();
          window.removeEventListener("click", stop, true);
        };
        window.addEventListener("click", stop, true);
      }
      window.setTimeout(() => {
        dragRef.current = null;
      }, 0);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    if (!selectOnTap) onSelect?.(id);
  }

  return (
    <div
      ref={frameRef}
      data-crop={crop ? JSON.stringify(crop) : undefined}
      data-visible-crop={JSON.stringify(cropWindow ?? (baked ? crop : null))}
      data-baked={baked ? "true" : undefined}
      data-photo-state={imageSrc && imageBroken ? "broken" : undefined}
      data-photo-ready={photoReady ? "true" : "false"}
      aria-busy={editable && imageSrc && !photoReady ? true : undefined}
      className={cn(
        "relative overflow-hidden bg-muted",
        !imageSrc && "h-96",
        fit === "cover" && "look-photo-cover",
        fit === "fill" && "h-full w-full rounded-none",
        editable && imageSrc && placementReady && "cursor-crosshair",
        className,
      )}
      onPointerDown={() => { framePointerDown.current = true; }}
      onPointerCancel={() => { framePointerDown.current = false; }}
      onClick={handleFrameClick}
    >
      {imageSrc && !imageBroken ? (
        <picture className={images ? "contents" : undefined}>
          {avifSrcSet ? <source type="image/avif" srcSet={avifSrcSet} sizes={sizes} /> : null}
          {webpSrcSet ? <source type="image/webp" srcSet={webpSrcSet} sizes={sizes} /> : null}
          <img
            src={imageSrc}
            srcSet={jpegSrcSet || undefined}
            sizes={jpegSrcSet ? sizes : undefined}
            alt={title || "Look"}
            referrerPolicy="no-referrer"
            draggable={false}
            onLoad={(event) => {
              const img = event.currentTarget;
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                setBrokenSrc((current) => (current === imageSrc ? null : current));
                setNatural({ w: img.naturalWidth, h: img.naturalHeight });
              }
            }}
            onError={() => setBrokenSrc(imageSrc)}
            style={
              imageStyle
                ? imageStyle
                : cropped && !baked
                  ? { visibility: "hidden" }
                  : undefined
            }
            className={cn(
              "look-photo-img block select-none",
              fit === "natural" && "w-full",
              fit !== "natural" && !imageStyle && "absolute inset-0 h-full w-full",
              fit !== "natural" && !imageStyle && (baked ? "object-contain" : "object-cover"),
              fit !== "natural" && imageStyle && "absolute",
            )}
          />
        </picture>
      ) : imageSrc && imageBroken ? (
        <PhotoPlaceholder />
      ) : (
        <button
          type="button"
          onClick={onPickImage}
          className="flex h-full min-h-11 w-full flex-col items-center justify-center gap-3 px-8 text-center"
        >
          <span className="flex size-12 items-center justify-center rounded-full bg-card text-foreground shadow-[var(--shadow-border)]">
            <ImagePlus className="size-5" />
          </span>
          <span className="ds-display text-2xl">Add a look photo</span>
          <span className="max-w-56 text-sm text-muted-foreground">
            Take a full-body shot, then pin each piece.
          </span>
        </button>
      )}

      {editable && imageSrc && !imageBroken && !photoReady ? (
        <p className="create-plate-loading" role="status" aria-live="polite">
          Loading photo
        </p>
      ) : null}

      {imageSrc && onImageTap && !editable ? (
        <button
          type="button"
          className="look-slide-hit"
          aria-label={title ? `Look, ${title}` : "Look"}
        />
      ) : null}

      {showTags && (!cropped || imageStyle || baked)
        ? (() => {
            let hidden = 0;
            const pins = tags.flatMap((tag, index) => {
              const point = baked && crop
                ? pinInCrop({ x: tag.x, y: tag.y }, crop)
                : cropWindow
                ? {
                    x: ((tag.x / 100 - cropWindow.x) / cropWindow.w) * 100,
                    y: ((tag.y / 100 - cropWindow.y) / cropWindow.h) * 100,
                  }
                : { x: tag.x, y: tag.y };
              const inside = "inside" in point ? point.inside : true;
              const edgeClearanceY = frame && frame.h > 0 ? (PIN_DOT_RADIUS_PX / frame.h) * 100 : 2;
              const clippedAtBottom = !editable && point.y > 100 - edgeClearanceY;
              if (!inside || !inFrame(point) || clippedAtBottom || point.y > maxPinY) {
                hidden += 1;
                return [];
              }
              const nudge = frame && !baked
                ? nudgePinInside(point.x, point.y, frame.w, frame.h)
                : { dx: 0, dy: 0, leader: false };
              return [
                <TagPin
                  key={tag.id}
                  id={tag.id}
                  index={index}
                  x={point.x}
                  y={point.y}
                  imageX={tag.x}
                  imageY={tag.y}
                  selected={selectedId === tag.id}
                  nudge={nudge}
                  label={tag.name || `Item ${index + 1}`}
                  onSelect={() => onSelect?.(tag.id)}
                  onPointerDown={(event) => handlePinPointerDown(tag.id, event)}
                />,
              ];
            });
            return (
              <>
                {pins}
                {!editable && hidden > 0 ? (
                  <button
                    type="button"
                    className="pin-more"
                    onClick={(event) => {
                      event.stopPropagation();
                      onHiddenPieces?.();
                    }}
                  >
                    +{hidden} {hidden === 1 ? "piece" : "pieces"}
                  </button>
                ) : null}
              </>
            );
          })()
        : null}
    </div>
  );
}
