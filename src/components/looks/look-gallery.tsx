import { memo, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { LookCanvas } from "@/components/looks/look-canvas";
import { galleryGesture } from "@/lib/looks/gallery";
import { formatSrcSet, type LookImages } from "@/lib/looks/image-variants";
import type { Look } from "@/lib/looks/types";

type Frame = "plate" | "wide" | "plain";

type LookGalleryProps = {
  look: Look;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onStepPin?: (direction: 1 | -1) => void;
  onSlide?: (index: number) => void;
  onHiddenPieces?: () => void;
  className?: string;
  fit?: "natural" | "cover" | "fill";
  sizes?: string;
  frame?: Frame;
};

function slideAlt(title: string) {
  return title ? `${title} detail` : "Look detail";
}

const SlidePicture = memo(function SlidePicture({
  imageSrc,
  images,
  alt,
  sizes,
}: {
  imageSrc: string;
  images?: LookImages;
  alt: string;
  sizes: string;
}) {
  const avif = images ? formatSrcSet(images, "avif") : "";
  const webp = images ? formatSrcSet(images, "webp") : "";
  const jpeg = images ? formatSrcSet(images, "jpeg") : "";
  return (
    <picture>
      {avif ? <source type="image/avif" srcSet={avif} sizes={sizes} /> : null}
      {webp ? <source type="image/webp" srcSet={webp} sizes={sizes} /> : null}
      <img
        src={imageSrc}
        srcSet={jpeg || undefined}
        sizes={jpeg ? sizes : undefined}
        alt={alt}
        loading="eager"
        draggable={false}
        className="look-gallery-img"
      />
    </picture>
  );
});

export function LookGallery({
  look,
  selectedId,
  onSelect,
  onStepPin,
  onSlide,
  onHiddenPieces,
  className,
  fit = "natural",
  sizes = "(min-width: 1024px) 40vw, (min-width: 768px) 50vw, 100vw",
  frame = "plate",
}: LookGalleryProps) {
  const slides = look.gallery ?? [];
  const canvas = (
    <LookCanvas
      imageSrc={look.imageSrc}
      title={look.title}
      tags={look.tags}
      crop={look.crop}
      baked={Boolean(look.images?.original)}
      images={look.images}
      sizes={sizes}
      selectedId={selectedId}
      onSelect={onSelect}
      onHiddenPieces={onHiddenPieces}
      fit={fit}
      className={className}
    />
  );
  if (!slides.length) {
    if (frame === "wide") {
      return <div className="wide-plate">{canvas}</div>;
    }
    return canvas;
  }
  return (
    <Gallery
      look={look}
      slides={slides}
      selectedId={selectedId}
      onSelect={onSelect}
      onStepPin={onStepPin}
      onSlide={onSlide}
      onHiddenPieces={onHiddenPieces}
      className={className}
      fit={fit}
      sizes={sizes}
      frame={frame}
    />
  );
}

function Gallery({
  look,
  slides,
  selectedId,
  onSelect,
  onStepPin,
  onSlide,
  onHiddenPieces,
  className,
  fit,
  sizes,
  frame,
}: {
  look: Look;
  slides: NonNullable<Look["gallery"]>;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onStepPin?: (direction: 1 | -1) => void;
  onSlide?: (index: number) => void;
  onHiddenPieces?: () => void;
  className?: string;
  fit: "natural" | "cover" | "fill";
  sizes: string;
  frame: Frame;
}) {
  const count = slides.length + 1;
  const [index, setIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const programmatic = useRef(false);
  const holding = useRef(false);
  const gesturing = useRef(false);
  const idleTimer = useRef(0);
  const settleTimer = useRef(0);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onSlideRef = useRef(onSlide);
  onSlideRef.current = onSlide;
  const indexRef = useRef(0);
  indexRef.current = index;
  function pinWord(count: number) {
    return count === 1 ? "1 pin" : `${count} pins`;
  }

  const pinCount = look.tags.length;

  function commit(next: number) {
    setIndex(next);
    onSlide?.(next);
  }

  function clearSettleTimer() {
    window.clearTimeout(settleTimer.current);
    settleTimer.current = 0;
  }

  // Swipe settle: publish the active index (counter, dashes, thumbs) only once
  // the track has stopped, so React does not repaint mid-snap on iOS Safari.
  function commitSettled() {
    clearSettleTimer();
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    if (programmatic.current) return;
    if (el.scrollWidth - el.clientWidth <= 1) return;
    const next = nearestIndex(el);
    const current = indexRef.current;
    if (next === current) return;
    if (current === 0 && next !== 0) onSelectRef.current?.(null);
    indexRef.current = next;
    setIndex(next);
    onSlideRef.current?.(next);
  }

  function armSettleFallback() {
    clearSettleTimer();
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = 0;
      commitSettled();
    }, 140);
  }

  function nearestIndex(el: HTMLDivElement) {
    let next = 0;
    let best = Infinity;
    for (let i = 0; i < el.children.length; i += 1) {
      const child = el.children.item(i) as HTMLElement | null;
      if (!child) continue;
      const dist = Math.abs(child.offsetLeft - el.scrollLeft);
      if (dist < best) {
        best = dist;
        next = i;
      }
    }
    return next;
  }

  function slideLeft(el: HTMLDivElement, slideIndex: number) {
    return (el.children.item(slideIndex) as HTMLElement | null)?.offsetLeft ?? 0;
  }

  function idleNow() {
    return !holding.current && !gesturing.current;
  }

  function clearIdleTimer() {
    window.clearTimeout(idleTimer.current);
    idleTimer.current = 0;
  }

  function markIdle() {
    if (holding.current) return;
    gesturing.current = false;
    programmatic.current = false;
    clearIdleTimer();
  }

  function armIdleFallback() {
    clearIdleTimer();
    const wait = typeof window !== "undefined" && "onscrollend" in window ? 480 : 140;
    idleTimer.current = window.setTimeout(() => {
      if (holding.current) return;
      markIdle();
    }, wait);
  }

  function beginGesture() {
    holding.current = true;
    gesturing.current = true;
    clearIdleTimer();
  }

  function endGesture() {
    holding.current = false;
    armIdleFallback();
  }

  function scrollTrackTo(el: HTMLDivElement, left: number) {
    programmatic.current = true;
    el.scrollTo({ left, behavior: "auto" });
    armIdleFallback();
  }

  useEffect(() => {
    if (!selectedId) return;
    if (indexRef.current === 0) {
      const el = trackRef.current;
      if (el && el.clientWidth > 0 && Math.abs(el.scrollLeft) > 2) scrollTrackTo(el, 0);
      onSlide?.(0);
      return;
    }
    programmatic.current = true;
    clearSettleTimer();
    setIndex(0);
    onSlide?.(0);
  }, [selectedId, onSlide]);

  useEffect(() => {
    if (!programmatic.current) return;
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) {
      programmatic.current = false;
      return;
    }
    const target = slideLeft(el, index);
    if (Math.abs(el.scrollLeft - target) <= 2) {
      programmatic.current = false;
      return;
    }
    const finish = () => {
      programmatic.current = false;
    };
    scrollTrackTo(el, target);
    el.addEventListener("scrollend", finish, { once: true });
    return () => {
      el.removeEventListener("scrollend", finish);
    };
  }, [index, count]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onScrollEnd = () => {
      commitSettled();
      if (holding.current) return;
      markIdle();
    };
    el.addEventListener("scrollend", onScrollEnd);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (!idleNow()) return;
            const now = trackRef.current;
            if (!now || now.clientWidth === 0) return;
            const target = slideLeft(now, indexRef.current);
            if (Math.abs(now.scrollLeft - target) <= 2) return;
            scrollTrackTo(now, target);
          });
    observer?.observe(el);
    return () => {
      el.removeEventListener("scrollend", onScrollEnd);
      observer?.disconnect();
      clearIdleTimer();
      clearSettleTimer();
      holding.current = false;
      gesturing.current = false;
      programmatic.current = false;
    };
  }, [count]);

  function go(next: number) {
    const clamped = Math.max(0, Math.min(count - 1, next));
    clearSettleTimer();
    if (clamped === index) return;
    if (index === 0 && clamped !== 0) onSelect?.(null);
    programmatic.current = true;
    commit(clamped);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const decision = galleryGesture({
      spotlight: Boolean(selectedId),
      key: event.key,
      slide: index,
      slideCount: count,
    });
    if (decision.action === "none" || decision.direction === 0) return;
    event.preventDefault();
    event.stopPropagation();
    if (decision.action === "step-pin") onStepPin?.(decision.direction);
    else go(decision.slide);
  }

  function onScroll() {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    if (!holding.current) armIdleFallback();
    if (programmatic.current) return;
    if (el.scrollWidth - el.clientWidth <= 1) return;
    const next = nearestIndex(el);
    if (next === indexRef.current) {
      clearSettleTimer();
      return;
    }
    armSettleFallback();
  }

  const stage = (
    <div className="look-gallery-stage">
      <div
        className="look-gallery-track"
        ref={trackRef}
        onScroll={onScroll}
        onPointerDown={beginGesture}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
        onTouchStart={beginGesture}
        onTouchEnd={endGesture}
        onTouchCancel={endGesture}
      >
        <div className="look-gallery-slide" data-active={index === 0} aria-label={`Photo 1 of ${count}`}>
          <LookCanvas
            imageSrc={look.imageSrc}
            title={look.title}
            tags={look.tags}
            crop={look.crop}
            baked={Boolean(look.images?.original)}
            images={look.images}
            sizes={sizes}
            selectedId={index === 0 ? selectedId : null}
            onSelect={onSelect}
            onHiddenPieces={onHiddenPieces}
            fit={fit}
            showTags={true}
            className={frame === "plain" ? "look-gallery-canvas" : className}
          />
        </div>
        {slides.map((slide, slideIndex) => {
          const position = slideIndex + 1;
          return (
            <div
              key={slide.id}
              className="look-gallery-slide"
              data-active={index === position}
              aria-label={`Photo ${position + 1} of ${count}`}
            >
              <SlidePicture
                imageSrc={slide.imageSrc}
                images={slide.images}
                alt={slideAlt(look.title)}
                sizes={sizes}
              />
            </div>
          );
        })}
      </div>
      <div className="look-gallery-phone">
        <span className="look-gallery-count">
          {index + 1} / {count}
        </span>
      </div>
      <div className="look-gallery-arrows">
        <button type="button" className="look-gallery-arrow" aria-label="Previous photo" disabled={index === 0} onClick={() => go(index - 1)}>
          ‹
        </button>
        <button type="button" className="look-gallery-arrow" aria-label="Next photo" disabled={index === count - 1} onClick={() => go(index + 1)}>
          ›
        </button>
      </div>
    </div>
  );

  const thumbs = (
    <div className="look-gallery-thumbs">
      {Array.from({ length: count }, (_, thumb) => {
        const photo = thumb === 0 ? { imageSrc: look.images?.thumb || look.imageSrc, crop: look.crop } : slides[thumb - 1];
        const label =
          thumb === 0
            ? `View cover photo 1 of ${count}${pinCount ? `, ${pinWord(pinCount)}` : ""}`
            : `View photo ${thumb + 1} of ${count}`;
        return (
          <button
            key={thumb === 0 ? "cover" : slides[thumb - 1]!.id}
            type="button"
            className="look-gallery-thumb"
            aria-label={label}
            aria-current={thumb === index ? "true" : undefined}
            onClick={() => go(thumb)}
          >
            <img src={photo?.imageSrc ?? ""} alt="" />
            {thumb === 0 && pinCount ? <span>{pinWord(pinCount)}</span> : null}
          </button>
        );
      })}
    </div>
  );

  const region = (
    <div
      className={frame === "wide" ? "wide-photo look-gallery" : `look-gallery${frame === "plain" && className ? ` ${className}` : ""}`}
      role="region"
      aria-roledescription="carousel"
      aria-label="Look photos"
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <p className="sr-only" aria-live="polite">{`Photo ${index + 1} of ${count}`}</p>
      {frame === "wide" ? <div className="wide-plate">{stage}</div> : stage}
      <div className="look-gallery-dashes" aria-hidden="true">
        {Array.from({ length: count }, (_, dash) => (
          <span key={dash} data-on={dash === index ? "true" : "false"} />
        ))}
      </div>
      {thumbs}
    </div>
  );
  return region;
}
