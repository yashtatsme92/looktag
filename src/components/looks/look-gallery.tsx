import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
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

function SlidePicture({
  imageSrc,
  images,
  alt,
  sizes,
  eager,
}: {
  imageSrc: string;
  images?: LookImages;
  alt: string;
  sizes: string;
  eager: boolean;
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
        loading={eager ? "eager" : "lazy"}
        draggable={false}
        className="look-gallery-img"
      />
    </picture>
  );
}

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
  const lock = useRef(false);
  const pinCount = look.tags.length;

  function commit(next: number) {
    setIndex(next);
    onSlide?.(next);
  }

  useEffect(() => {
    if (!selectedId) return;
    setIndex(0);
    onSlide?.(0);
  }, [selectedId, onSlide]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || el.clientWidth === 0) return;
    const target = index * el.clientWidth;
    if (Math.abs(el.scrollLeft - target) <= 1) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lock.current = true;
    el.scrollTo({ left: target, behavior: reduce ? "auto" : "smooth" });
    const finish = () => {
      lock.current = false;
    };
    el.addEventListener("scrollend", finish, { once: true });
    const timer = window.setTimeout(finish, reduce ? 0 : 800);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("scrollend", finish);
      lock.current = false;
    };
  }, [index, count]);

  function go(next: number) {
    const clamped = Math.max(0, Math.min(count - 1, next));
    if (clamped === index) return;
    if (index === 0 && clamped !== 0) onSelect?.(null);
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
    if (!el || lock.current || el.clientWidth === 0) return;
    if (el.scrollWidth - el.clientWidth <= 1) return;
    const next = Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / el.clientWidth)));
    if (next === index) return;
    if (index === 0 && next !== 0) onSelect?.(null);
    commit(next);
  }

  const stage = (
    <div className="look-gallery-stage">
      <div className="look-gallery-track" ref={trackRef} onScroll={onScroll}>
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
            showTags={index === 0}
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
                eager={position === index || position === index + 1}
              />
            </div>
          );
        })}
      </div>
      <div className="look-gallery-phone">
        <div className="look-gallery-dashes" aria-hidden="true">
          {Array.from({ length: count }, (_, dash) => (
            <span key={dash} data-on={dash === index ? "true" : "false"} />
          ))}
        </div>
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
            ? `View cover photo 1 of ${count}${pinCount ? `, ${pinCount} pins` : ""}`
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
            {thumb === 0 && pinCount ? <span>{pinCount} pins</span> : null}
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
      {thumbs}
    </div>
  );
  return region;
}
