import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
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
};

/**
 * Bottom sheet for Share below 1024px. Copy link and Share via… are explicit
 * rows: opening the sheet never calls `navigator.share` on its own.
 */
export function ShareSheet({ open, onClose, title, text, url, kind = "look", returnTo }: ShareSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const native = open && canNativeShare();

  useOverlay(open, sheetRef, onClose, { returnTo });

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  async function copyLink() {
    const result = await copyShareUrl(url, kind);
    track("look_shared", { channel: shareChannel(result) });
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
      track("look_shared", { channel: shareChannel("shared") });
      toast.success("Shared");
      onClose();
    }
  }

  return createPortal(
    <div className="look-sheet-host">
      <div className="look-sheet-scrim" aria-hidden onClick={onClose} />
      <div
        ref={sheetRef}
        className="look-sheet share-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-sheet-title"
        tabIndex={-1}
        data-overlay-root=""
        data-share-sheet=""
      >
        <span className="look-sheet-grab" aria-hidden />
        <h2 id="share-sheet-title" className="look-sheet-title">
          Share look
        </h2>
        <div className="share-sheet-actions">
          <button type="button" className="share-sheet-copy" onClick={() => void copyLink()}>
            {copied ? "Link copied" : "Copy link"}
          </button>
          {native ? (
            <button type="button" className="share-sheet-via" onClick={() => void shareVia()}>
              Share via…
            </button>
          ) : null}
          <button type="button" className="share-sheet-cancel" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
