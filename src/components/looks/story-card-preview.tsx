import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Link2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { shareChannel } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/runtime";
import { copyShareUrl, canShareStoryFile, downloadStoryFile, iosPressHoldSave, shareStoryFile } from "@/lib/looks/share";
import { storyAbsoluteUrl, storyDownloadName, storyLookPath, storyStickerHint } from "@/lib/og/story-card";
import { useOverlay } from "@/lib/overlay/use-overlay";

export type StoryShareTarget = {
  surface: "look" | "profile";
  imagePath: string;
  linkUrl: string;
  fileName: string;
  hint: string;
};

export function lookStoryTarget(look: { id: string; creatorHandle?: string | null }): StoryShareTarget {
  const path = storyLookPath({ id: look.id, handle: look.creatorHandle });
  return {
    surface: "look",
    imagePath: `/story/look/${encodeURIComponent(look.id)}.png`,
    linkUrl: storyAbsoluteUrl(path),
    fileName: storyDownloadName(look.creatorHandle || look.id),
    hint: storyStickerHint(path),
  };
}

export function creatorStoryTarget(handle: string): StoryShareTarget {
  const path = `/${handle}`;
  return {
    surface: "profile",
    imagePath: `/story/creator/${encodeURIComponent(handle)}.png`,
    linkUrl: storyAbsoluteUrl(path),
    fileName: storyDownloadName(handle),
    hint: storyStickerHint(path),
  };
}

type Phase = "loading" | "ready" | "error";

export function StoryPreviewBody({ story }: { story: StoryShareTarget }) {
  const [phase, setPhase] = useState<Phase>("loading");
  const [file, setFile] = useState<File | null>(null);
  const [copied, setCopied] = useState(false);
  const ios = iosPressHoldSave();

  useEffect(() => {
    let cancelled = false;
    const ctrl = new AbortController();
    setPhase("loading");
    setFile(null);
    setCopied(false);
    fetch(story.imagePath, { signal: ctrl.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const blob = await response.blob();
        if (cancelled) return;
        setFile(new File([blob], story.fileName, { type: "image/png" }));
        setPhase("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        setPhase("error");
      });
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [story.imagePath, story.fileName]);

  const canShare = file ? canShareStoryFile(file) : false;

  async function copyLink() {
    const result = await copyShareUrl(story.linkUrl, story.surface === "profile" ? "creator" : "look");
    track(story.surface === "profile" ? "profile_shared" : "look_shared", {
      channel: shareChannel(result === "copied" ? "copied" : "shown"),
      ...(story.surface === "profile" ? { from: "profile" as const } : {}),
    });
    if (result === "copied") {
      setCopied(true);
      toast.success("Link copied");
      return;
    }
    toast.message(story.linkUrl);
  }

  async function shareImage() {
    if (!file) return;
    const result = await shareStoryFile(file);
    if (result === "aborted" || result === "unavailable") return;
    track("story_card_exported", { story_surface: story.surface, story_method: "web_share" });
    toast.success("Shared");
  }

  function saveImage() {
    if (!file) return;
    downloadStoryFile(file, story.fileName);
    track("story_card_exported", { story_surface: story.surface, story_method: "download" });
    toast.success("Saved");
  }

  const copyClass = phase === "ready" ? "share-sheet-via" : "share-sheet-copy";

  return (
    <div data-story-state={phase}>
      {phase === "error" ? (
        <p className="story-card-error">Couldn't prepare the Story card</p>
      ) : (
        <div className="story-preview-frame">
          <img src={story.imagePath} alt="Story card preview" data-story-preview="" />
        </div>
      )}
      {phase === "loading" ? <p className="story-card-hint">Preparing…</p> : null}
      {phase !== "error" ? <p className="story-card-hint">{story.hint}</p> : null}
      {phase !== "error" && ios ? <p className="story-card-hint">Press and hold the image to save</p> : null}
      <div className="share-sheet-actions">
        {phase === "ready" && canShare ? (
          <button type="button" className="share-sheet-copy" onClick={() => void shareImage()}>
            <Upload className="size-4" aria-hidden />
            Share image
          </button>
        ) : null}
        {phase === "ready" ? (
          <div className="story-card-pair">
            <button type="button" className={canShare ? "share-sheet-via" : "share-sheet-copy"} onClick={saveImage}>
              <Download className="size-4" aria-hidden />
              Save image
            </button>
            <button type="button" className="share-sheet-via" onClick={() => void copyLink()}>
              <Link2 className="size-4" aria-hidden />
              {copied ? "Link copied" : "Copy link"}
            </button>
          </div>
        ) : (
          <button type="button" className={copyClass} onClick={() => void copyLink()}>
            <Link2 className="size-4" aria-hidden />
            {copied ? "Link copied" : "Copy link"}
          </button>
        )}
      </div>
    </div>
  );
}

export function StoryCardModal({
  open,
  onClose,
  story,
  returnTo,
}: {
  open: boolean;
  onClose: () => void;
  story: StoryShareTarget;
  returnTo?: () => HTMLElement | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useOverlay(open, ref, onClose, { returnTo });
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="story-card-modal-host">
      <div className="story-card-modal-scrim" aria-hidden onClick={onClose} />
      <div
        ref={ref}
        className="story-card-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="story-card-modal-title"
        tabIndex={-1}
        data-overlay-root=""
        data-story-modal=""
      >
        <div className="story-preview-head">
          <span className="story-icon-spacer" aria-hidden />
          <h2 id="story-card-modal-title" className="look-sheet-title">
            Story card
          </h2>
          <button type="button" className="story-icon-btn" aria-label="Close" onClick={onClose}>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <StoryPreviewBody story={story} />
      </div>
    </div>,
    document.body,
  );
}
