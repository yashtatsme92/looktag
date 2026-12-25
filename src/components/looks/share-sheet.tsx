import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, Link2, Share, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { StoryPreviewBody, type StoryShareTarget } from "@/components/looks/story-card-preview";
import { shareChannel } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/runtime";
import { canNativeShare, copyShareUrl, nativeShare, type ShareKind } from "@/lib/looks/share";
import { useOverlay } from "@/lib/overlay/use-overlay";

type ShareSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  text?: string;
  url: string;
  kind?: ShareKind;
  returnTo?: () => HTMLElement | null;
  /** When set, a Story card row opens the 9:16 preview inside this sheet. */
  story?: StoryShareTarget;
  /** Profile opens the preview directly. Back closes the sheet. */
  initialStep?: "share" | "story";
};

/**
 * Bottom sheet for Share below 1024px. Copy link and Share via… are explicit
 * rows: opening the sheet never calls `navigator.share` on its own.
 */
export function ShareSheet({
  open,
  onClose,
  title,
  text,
  url,
  kind = "look",
  returnTo,
  story,
  initialStep = "share",
}: ShareSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [step, setStep] = useState<"share" | "story">(initialStep);
  const native = open && canNativeShare();

  useOverlay(open, sheetRef, onClose, { returnTo });

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
    setStep(initialStep);
  }, [open, initialStep]);

  if (!open || typeof document === "undefined") return null;

  async function copyLink() {
    const result = await copyShareUrl(url, kind);
    track(kind === "creator" ? "profile_shared" : "look_shared", {
      channel: shareChannel(result),
      ...(kind === "creator" ? { from: "profile" as const } : {}),
    });
    if (result === "copied") {
      setCopied(true);
      toast.success("Link copied");
      return;
    }
    toast.message(url);
  }

  async function shareVia() {
    const result = await nativeShare({ title, text, url, kind });
    if (result === "shared") {
      track(kind === "creator" ? "profile_shared" : "look_shared", {
        channel: shareChannel("shared"),
        ...(kind === "creator" ? { from: "profile" as const } : {}),
      });
      toast.success("Shared");
      onClose();
    }
  }

  const preview = step === "story" && story;

  return createPortal(
    <div className="look-sheet-host">
      <div className="look-sheet-scrim" aria-hidden onClick={onClose} />
      <div
        ref={sheetRef}
        className={preview ? "look-sheet share-sheet story-preview-sheet" : "look-sheet share-sheet"}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-sheet-title"
        tabIndex={-1}
        data-overlay-root=""
        data-share-sheet=""
      >
        <span className="look-sheet-grab" aria-hidden />
        {preview ? (
          <div className="story-preview-head">
            <button type="button" className="story-icon-btn" aria-label="Back" onClick={() => {
                if (initialStep === "story") onClose();
                else setStep("share");
              }}>
              <ChevronLeft className="size-5" aria-hidden />
            </button>
            <h2 id="share-sheet-title" className="look-sheet-title">
              Story card
            </h2>
            <button type="button" className="story-icon-btn" aria-label="Close" onClick={onClose}>
              <X className="size-5" aria-hidden />
            </button>
          </div>
        ) : (
          <>
            <h2 id="share-sheet-title" className="look-sheet-title">
              Share look
            </h2>
            {title ? <p className="look-sheet-sub">{title}</p> : null}
          </>
        )}
        {preview && story ? (
          <StoryPreviewBody story={story} />
        ) : (
          <div className="share-sheet-actions">
            <button type="button" className="share-sheet-copy" onClick={() => void copyLink()}>
              <Link2 className="size-4" aria-hidden />
              {copied ? "Link copied" : "Copy link"}
            </button>
            {native ? (
              <button type="button" className="share-sheet-via" onClick={() => void shareVia()}>
                <Share className="size-4" aria-hidden />
                Share via…
              </button>
            ) : null}
            {story ? (
              <button type="button" className="share-sheet-story" onClick={() => setStep("story")}>
                <Smartphone className="size-4" aria-hidden />
                Story card
              </button>
            ) : null}
            <button type="button" className="share-sheet-cancel" onClick={onClose}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
