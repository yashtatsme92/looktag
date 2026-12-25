import { useEffect, useRef, useState } from "react";
import { Camera, ChevronLeft, ImagePlus, Images, Plus, ScanSearch, X } from "lucide-react";
import { LookCanvas } from "@/components/looks/look-canvas";
import { PhotoStrip } from "@/components/looks/photo-strip";
import type { DraftPhoto } from "@/lib/looks/gallery-client";
import { CropStage } from "@/components/looks/crop-stage";
import { StyleLinkField } from "@/components/labels/style-pin-note";
import { PieceThumb } from "@/components/looks/piece-thumb";
import { pieceLine } from "@/lib/home/echo";
import { formatCreateUploadError, getCreateUploadPresentation } from "@/lib/looks/create-upload";
import { UploadProgress } from "@/components/ds/upload-progress";
import type { PhoneCreateStepId } from "@/lib/looks/create-steps";
import { FIND_PIECES_COPY, type FindPiecesState } from "@/lib/looks/find-pieces";
import { detectRetailer, getRetailer, RETAILERS } from "@/lib/looks/retailers";
import type { CropRect } from "@/lib/looks/crop";
import type { Look, ProductTag } from "@/lib/looks/types";
import { FIT_NOTE_MAX_LENGTH } from "@/lib/looks/offers";
import { useKeyboardDock } from "@/components/looks/use-keyboard-dock";
import { chipLabel, type IgChip } from "@/lib/looks/ig-import";
import { cn } from "@/lib/utils";

type PhoneCreateProps = {
  look: Look;
  mode: "create" | "edit";
  step: PhoneCreateStepId;
  selectedId: string | null;
  finding: boolean;
  suggestNote: string | null;
  saving: boolean;
  readingPhoto: boolean;
  uploadProgress?: number | null;
  photoError: string | null;
  dragOver: boolean;
  saveLabel: string;
  onStep: (step: PhoneCreateStepId) => void;
  cropBase: CropRect | null;
  cropReady: boolean;
  cropEditing: boolean;
  outsideCropPins: number[] | null;
  onCropReady: (ready: boolean) => void;
  onCropBase: (crop: CropRect) => void;
  onCropChange: (crop: CropRect) => void;
  onUsePhoto: () => void;
  onSkipCrop: () => void;
  onEditCrop: () => void;
  onCancelCrop: () => void;
  discardCropAsk?: boolean;
  onDiscardCrop?: () => void;
  onKeepEditingCrop?: () => void;
  onSaveCrop: () => void;
  onAdjustCrop: () => void;
  onKeepCrop: () => void;
  onPatch: (partial: Partial<Look>) => void;
  onSelect: (id: string | null) => void;
  onAddTag: (x: number, y: number) => void;
  onMoveTag: (id: string, x: number, y: number) => void;
  onUpdateTag: (tag: ProductTag) => void;
  onRemoveTag: (id: string) => void;
  onFind: () => void;
  findState?: FindPiecesState;
  findMessage?: string | null;
  titleError?: boolean;
  onTitleErrorClear?: () => void;
  draftNote?: string | null;
  guest?: boolean;
  onAddPin: () => void;
  photoReady?: boolean;
  onPhotoReady?: (ready: boolean) => void;
  onVisibleCrop?: (crop: CropRect | null) => void;
  onDonePins: () => void;
  onContinueDetails: () => void;
  onPublish: () => void;
  onSaveDraft: () => void;
  onCancel: () => void;
  onReset?: () => void;
  onDragOver: (over: boolean) => void;
  onFiles: (files: FileList | null) => void | Promise<void>;
  onCamera: () => void;
  onLibrary: () => void;
  extras?: DraftPhoto[];
  extraProgress?: Record<string, number | null | undefined>;
  onExtraFiles?: (files: FileList | null) => void;
  onRemoveExtra?: (key: string) => void;
  onMoveExtra?: (from: number, to: number) => void;
  onSetCover?: (key: string, pins: "move" | "clear") => void;
  igActive?: boolean;
  igPaste?: string;
  igTitle?: string;
  igCaption?: string;
  igSuggestions?: IgChip[];
  igLinks?: string[];
  igArmedId?: string | null;
  onImportInstagram?: () => void;
  onIgPaste?: (value: string) => void;
  onIgParse?: () => void;
  onIgCommit?: () => void;
  onIgSkip?: () => void;
  onIgContinue?: () => void;
  onIgUseTitle?: () => void;
  onIgUseCaption?: () => void;
  onIgArm?: (id: string) => void;
  onIgDismiss?: (id: string) => void;
  onIgPlace?: () => void;
  onIgUseLink?: (url: string) => void;
  onIgBack?: () => void;
};

export function PhoneCreate(props: PhoneCreateProps) {
  const { step, look, mode } = props;
  useKeyboardDock();
  const editorLook =
    mode === "edit" && look.images?.original
      ? { ...look, imageSrc: look.images.original }
      : look;
  return (
    <>
      {step === "photo" ? <PhotoEntry {...props} /> : null}
      {step === "crop" ? <CropStep {...props} look={editorLook} /> : null}
      {step === "caption" ? <CaptionStep {...props} /> : null}
      {step === "pins" || step === "piece" ? <PinPlate {...props} look={editorLook} /> : null}
      {step === "details" ? <DetailsStep {...props} look={editorLook} /> : null}
      {step === "publish" || step === "name" ? <ReadyStep {...props} look={editorLook} /> : null}
    </>
  );
}

function PhotoEntry({
  look,
  readingPhoto,
  uploadProgress = null,
  photoError,
  dragOver,
  onDragOver,
  onFiles,
  onCamera,
  onLibrary,
  onCancel,
  onReset,
  onImportInstagram,
}: PhoneCreateProps) {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    setTouch(window.matchMedia("(pointer: coarse)").matches);
  }, []);
  const copy = getCreateUploadPresentation({ phone: touch, reading: readingPhoto });
  const errorMessage = formatCreateUploadError(photoError);
  const [discardAsk, setDiscardAsk] = useState(false);
  const unsaved = look.tags.length > 0 || Boolean(look.title.trim());

  return (
    <div className="create-paper">
      <header className="create-paper-bar">
        <button
          type="button"
          className="create-paper-back create-paper-close w-11 justify-center"
          aria-label="Close"
          onClick={() => (unsaved ? setDiscardAsk(true) : onCancel())}
        >
          <X className="size-[18px]" strokeWidth={1.75} />
        </button>
        <span className="create-paper-close-spacer w-11" />
        <h1 className="create-paper-title">Create</h1>
        <span className="w-11" />
      </header>
      <div className="create-entry">
        <div
          className={cn("create-entry-plate", dragOver && "create-entry-plate-over")}
          onDragOver={(event) => {
            if (readingPhoto) return;
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            onDragOver(true);
          }}
          onDragLeave={() => onDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            onDragOver(false);
            if (readingPhoto) return;
            if (!event.dataTransfer.files.length) return;
            void onFiles(event.dataTransfer.files);
          }}
        >
          <span className="create-entry-mark">
            <ImagePlus className="size-7" strokeWidth={1.6} />
          </span>
          <p className="create-entry-title">{copy.title}</p>
          <p className="create-entry-body">{copy.body}</p>
          {errorMessage ? (
            <p className="create-entry-error" role="alert">
              {errorMessage}
            </p>
          ) : null}
          <UploadProgress value={uploadProgress} />
          <div className="create-entry-actions">
            <button type="button" className="create-btn-primary" onClick={onLibrary} disabled={readingPhoto}>
              <ImagePlus className="size-4" />
              {copy.primaryLabel}
            </button>
            {copy.secondaryLabel ? (
              <button type="button" className="create-btn-secondary" onClick={onCamera} disabled={readingPhoto}>
                <Camera className="size-4" />
                {copy.secondaryLabel}
              </button>
            ) : null}
          </div>
          {onImportInstagram ? (
            <div className="create-ig">
              <p className="create-ig-or"><span>or</span></p>
              <button type="button" className="create-ig-import" aria-label="Import from Instagram" onClick={onImportInstagram} disabled={readingPhoto}>
                <Images className="size-4" strokeWidth={1.75} />
                Import from Instagram
              </button>
              <p className="create-ig-help">Pick up to 6 photos you saved, then paste the caption.</p>
            </div>
          ) : null}
        </div>
      </div>
      {discardAsk ? (
        <div className="crop-outside-scrim">
          <section
            className="crop-outside-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-discard-title"
            onKeyDown={(event) => {
              if (event.key === "Escape") setDiscardAsk(false);
              if (event.key === "Tab") {
                const items = event.currentTarget.querySelectorAll("button");
                const first = items[0];
                const last = items[items.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                  event.preventDefault();
                  last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                  event.preventDefault();
                  first.focus();
                }
              }
            }}
          >
            <h2 id="create-discard-title">Discard this look?</h2>
            <p>Your pins and details will be lost.</p>
            <div className="crop-outside-actions">
              <button type="button" className="create-btn-ghost" autoFocus onClick={() => setDiscardAsk(false)}>
                Keep
              </button>
              <button type="button" className="create-btn-primary" onClick={() => {
                onReset?.();
                onCancel();
              }}>
                Discard
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function PinPlate({
  look,
  step,
  selectedId,
  finding,
  suggestNote,
  onSelect,
  onAddTag,
  onMoveTag,
  onUpdateTag,
  onRemoveTag,
  onFind,
  findState = "free",
  findMessage,
  onAddPin,
  photoReady = false,
  onPhotoReady,
  onVisibleCrop,
  onDonePins,
  onLibrary,
  onStep,
  mode,
  igActive = false,
  igSuggestions = [],
  igArmedId = null,
  onIgArm,
  onIgDismiss,
  onIgPlace,
  onIgBack,
}: PhoneCreateProps) {
  const unavailable = findState === "unavailable";
  // Inert until the AI status call settles, so the button never flips from enabled to disabled.
  const findInert = unavailable || finding || findState === "checking" || !photoReady;
  const selected = look.tags.find((tag) => tag.id === selectedId) ?? null;
  const armed = igSuggestions.find((chip) => chip.id === igArmedId) ?? null;
  const hint = armed
    ? `Tap the photo to place ${armed.brand || armed.name}`
    : !photoReady
    ? "Loading photo"
    : finding
      ? FIND_PIECES_COPY.finding
      : suggestNote || "Tap the look to place a pin";

  return (
    <div
      className="create-plate"
      data-step={step}
      data-kb-root
      data-photo-ready={photoReady ? "true" : "false"}
      aria-busy={!photoReady ? true : undefined}
    >
      <header className="create-plate-bar">
        <button
          type="button"
          className="create-plate-back"
          aria-label="Back"
          onClick={() => {
            if (step === "piece") {
              onStep("pins");
              return;
            }
            if (mode !== "edit" && igActive) {
              onIgBack?.();
              return;
            }
            onStep(mode === "edit" ? "publish" : "crop");
          }}
        >
          <ChevronLeft className="size-[18px]" strokeWidth={1.75} />
        </button>
        <p className="create-plate-title">{step === "piece" ? "Piece" : "Pin pieces"}</p>
        <button type="button" className="create-plate-done" onClick={step === "piece" ? () => onStep("pins") : onDonePins}>
          Done
        </button>
      </header>
      <LookCanvas
        imageSrc={look.imageSrc}
        title={look.title}
        tags={look.tags}
        crop={look.crop}
        selectedId={selectedId}
        editable
        fit="fill"
        className="create-plate-canvas"
        onSelect={onSelect}
        onAddTag={onAddTag}
        onMoveTag={onMoveTag}
        onPickImage={onLibrary}
        onPhotoReady={onPhotoReady}
        onVisibleCrop={onVisibleCrop}
        selectOnTap
      />
      {step === "piece" && selected ? (
        <PieceChip
          look={look}
          tag={selected}
          onChange={onUpdateTag}
          onRemove={() => onRemoveTag(selected.id)}
          onDone={() => onStep("pins")}
        />
      ) : (
        <div className="create-pin-dock">
          {step !== "piece" && igSuggestions.length > 0 ? (
            <div className="ig-caption-row">
              <div className="ig-caption-meta">
                <p className="ig-caption-kicker">From caption</p>
                <p className="ig-caption-count">{look.tags.length} pinned · {igSuggestions.length} to place</p>
              </div>
              <div className="ig-chip-scroller" role="group" aria-label="From caption">
                {igSuggestions.map((chip) => {
                  const pressed = chip.id === igArmedId;
                  const label = chipLabel(chip);
                  return (
                    <div key={chip.id} className={cn("ig-chip", pressed && "ig-chip-armed")}>
                      <button
                        type="button"
                        className="ig-chip-main"
                        aria-pressed={pressed}
                        aria-label={label}
                        onClick={() => onIgArm?.(chip.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" && pressed) {
                            event.preventDefault();
                            onIgPlace?.();
                          }
                        }}
                      >
                        <strong>{chip.brand || chip.name}</strong>
                        {chip.brand && chip.name ? <span>{chip.name}</span> : null}
                      </button>
                      <button
                        type="button"
                        className="ig-chip-dismiss"
                        aria-label={`Dismiss ${label}`}
                        onClick={() => onIgDismiss?.(chip.id)}
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
          <p className="create-pin-hint">{hint}</p>
          {suggestNote && !finding ? (
            <p className="create-pin-hint create-pin-hint-quiet">Keep, nudge, or delete — same piece cards</p>
          ) : null}
          <div className="create-pin-find" data-find-state={findState}>
            <button
              type="button"
              className="create-find"
              onClick={() => {
                if (findInert) return;
                onFind();
              }}
              disabled={!photoReady}
              aria-disabled={findInert ? "true" : undefined}
              aria-busy={!photoReady || findState === "checking" || finding ? "true" : undefined}
              aria-describedby={unavailable || findMessage ? "create-find-note" : undefined}
            >
              <ScanSearch className="size-4" />
              Find pieces in photo
            </button>
            {unavailable || findMessage ? (
              <p id="create-find-note" className="create-find-note" role="status">
                {unavailable ? FIND_PIECES_COPY.unavailable : findMessage}
              </p>
            ) : null}
          </div>
          <div className="create-pin-actions">
            <button type="button" className="create-btn-ghost create-btn-done" onClick={onDonePins}>
              Done
            </button>
            <button
              type="button"
              className="create-btn-primary create-btn-pin"
              onClick={onAddPin}
              disabled={!photoReady}
            >
              <Plus className="size-4" />
              Add pin
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CaptionStep({
  look,
  igPaste = "",
  igTitle = "",
  igCaption = "",
  igSuggestions = [],
  igLinks = [],
  onStep,
  onIgPaste,
  onIgParse,
  onIgCommit,
  onIgSkip,
  onIgContinue,
  onIgUseTitle,
  onIgUseCaption,
  onIgUseLink,
}: PhoneCreateProps) {
  const parseRef = useRef(onIgParse);
  parseRef.current = onIgParse;
  useEffect(() => {
    if (!igPaste.trim()) return;
    const id = window.setTimeout(() => parseRef.current?.(), 300);
    return () => window.clearTimeout(id);
  }, [igPaste]);
  const parsed = Boolean(igTitle || igCaption || igSuggestions.length || igLinks.length);
  const nothing = igPaste.trim().length > 0 && parsed && igSuggestions.length === 0 && igLinks.length === 0 && !igTitle;
  return (
    <div className="create-paper" data-step="caption">
      <header className="create-paper-bar">
        <button type="button" className="create-paper-back" aria-label="Back" onClick={() => onStep("crop")}>
          <ChevronLeft className="size-[18px]" strokeWidth={1.75} />
        </button>
        <h1 className="create-paper-title">From Instagram</h1>
        <span className="w-11" />
      </header>
      <div className="create-ig-caption">
        {look.imageSrc ? (
          <img className="create-ig-thumb" src={look.imageSrc} alt="" />
        ) : null}
        <p className="create-kicker">From Instagram</p>
        <label className="create-ig-label" htmlFor="ig-caption">
          Paste Instagram caption
          <span className="create-kicker-optional"> · optional</span>
        </label>
        <textarea
          id="ig-caption"
          className="create-field create-caption create-ig-text"
          maxLength={4000}
          placeholder="Paste the caption from your post"
          value={igPaste}
          onChange={(event) => onIgPaste?.(event.target.value.slice(0, 4000))}
          onBlur={() => onIgCommit?.()}
        />
        <p className="create-ig-count">{igPaste.length} / 4000</p>
        {igSuggestions.length > 0 ? (
          <p className="create-ig-found" role="status">
            {igSuggestions.length} {igSuggestions.length === 1 ? "piece" : "pieces"} found — you’ll place them next.
          </p>
        ) : null}
        {nothing ? (
          <p className="create-ig-found" role="status">No brands found in that caption — pin your pieces as usual.</p>
        ) : null}
        <div className="create-ig-suggest">
          {igTitle && !look.title.trim() ? (
            <button type="button" className="ig-suggest" onClick={onIgUseTitle}>Use “{igTitle}” as title</button>
          ) : null}
          {igCaption && !look.caption.trim() ? (
            <button type="button" className="ig-suggest" onClick={onIgUseCaption}>Use cleaned caption</button>
          ) : null}
          {igLinks.map((url) => {
            let host = url;
            try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* keep */ }
            return (
              <div key={url} className="ig-link-row">
                <span>Link · {host}</span>
                <button type="button" className="ig-suggest" onClick={() => onIgUseLink?.(url)}>Use for a piece</button>
              </div>
            );
          })}
        </div>
      </div>
      <div className="create-paper-dock">
        <button type="button" className="create-btn-ghost" onClick={onIgSkip}>Skip</button>
        <button type="button" className="create-btn-primary" onClick={onIgContinue}>Continue to pin</button>
        <p className="create-ig-publish">Nothing is published until you tap Publish look.</p>
      </div>
    </div>
  );
}

function PieceChip({
  look,
  tag,
  onChange,
  onRemove,
  onDone,
}: {
  look: Look;
  tag: ProductTag;
  onChange: (tag: ProductTag) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const retailer = getRetailer(tag.retailerId)?.name || tag.brand;
  return (
    <div className="create-piece" role="dialog" aria-label="Edit piece" onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onDone();
      }
    }}>
      <div className="create-piece-row">
        <PieceThumb lookSrc={look.imageSrc} x={tag.x} y={tag.y} alt="" size="sm" />
        <div className="create-piece-fields">
          <input
            className="create-piece-name"
            name="looktag-piece"
            aria-label="Piece"
            value={tag.name}
            placeholder="Piece"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            enterKeyHint="next"
            onChange={(event) => onChange({ ...tag, name: event.target.value })}
          />
          <input
            className="create-piece-retailer"
            aria-label="Retailer"
            value={retailer}
            placeholder="Retailer"
            autoComplete="off"
            inputMode="text"
            enterKeyHint="next"
            onChange={(event) => onChange(applyRetailer(tag, event.target.value))}
          />
        </div>
      </div>
      <input
        className="create-piece-link"
        aria-label="Link"
        placeholder="Link (optional)"
        inputMode="url"
        enterKeyHint="done"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        value={tag.url}
        onChange={(event) => {
          const url = event.target.value;
          const detected = detectRetailer(url);
          onChange({
            ...tag,
            url,
            retailerId: detected?.id || tag.retailerId,
          });
        }}
      />
      <input
        className="create-piece-link"
        aria-label="Fit / sizing note"
        placeholder="Fit note (e.g. Size S, runs oversized)"
        autoComplete="off"
        autoCapitalize="sentences"
        maxLength={FIT_NOTE_MAX_LENGTH}
        value={tag.fitNote ?? ""}
        onChange={(event) => onChange({ ...tag, fitNote: event.target.value })}
      />
      <StyleLinkField styleId={tag.styleId} onChange={(styleId) => onChange({ ...tag, styleId })} />
      <div className="create-piece-dock" data-kb-dock>
        <button type="button" className="create-btn-primary" onClick={onDone}>
          Done
        </button>
      </div>
      <button type="button" className="create-piece-remove" onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}

function applyRetailer(tag: ProductTag, text: string): ProductTag {
  const match = RETAILERS.find((row) => row.name.toLowerCase() === text.trim().toLowerCase());
  if (match) return { ...tag, retailerId: match.id };
  return { ...tag, retailerId: "", brand: text };
}

function DetailsStep({
  look,
  readingPhoto,
  onPatch,
  onStep,
  onContinueDetails,
  onEditCrop,
  titleError,
  onTitleErrorClear,
  extras,
  extraProgress,
  onExtraFiles,
  onRemoveExtra,
  onMoveExtra,
  onSetCover,
}: PhoneCreateProps) {
  const hasTitle = look.title.trim().length > 0;
  return (
    <div className="create-paper" data-kb-root>
      <header className="create-paper-bar">
        <button type="button" className="create-paper-back" onClick={() => onStep("pins")}>
          <ChevronLeft className="size-[18px]" strokeWidth={1.75} />
          Back
        </button>
        <h1 className="create-paper-title">Details</h1>
        <span className="w-14" />
      </header>
      <div className="create-details">
        <div className="create-details-photo">
          <LookCanvas
            imageSrc={look.imageSrc}
            title={look.title}
            tags={look.tags}
            crop={look.crop}
            fit="fill"
            className="create-plate-canvas"
          />
        </div>
        <div className="create-details-pane">
        <label className="create-kicker" htmlFor="create-title">
          Title
        </label>
        <input
          id="create-title"
          className="create-field"
          value={look.title}
          placeholder="Name this look"
          autoComplete="off"
          autoCapitalize="sentences"
          inputMode="text"
          enterKeyHint="next"
          required
          aria-invalid={titleError && !hasTitle ? "true" : undefined}
          aria-describedby={titleError && !hasTitle ? "create-title-error" : undefined}
          onChange={(event) => {
            onPatch({ title: event.target.value });
            if (event.target.value.trim()) onTitleErrorClear?.();
          }}
        />
        {titleError && !hasTitle ? (
          <p id="create-title-error" className="create-field-error" role="alert">
            Add a title
          </p>
        ) : null}
        <label className="create-kicker" htmlFor="create-caption">
          Caption <span className="create-kicker-optional">(optional)</span>
        </label>
        <textarea
          id="create-caption"
          className="create-field create-caption"
          value={look.caption}
          placeholder="Press linen for Friday."
          rows={3}
          autoComplete="off"
          autoCapitalize="sentences"
          inputMode="text"
          enterKeyHint="enter"
          onChange={(event) => onPatch({ caption: event.target.value })}
        />
        <button type="button" className="create-btn-ghost create-details-crop" onClick={onEditCrop}>
          Edit crop
        </button>
        {onExtraFiles && extras && onRemoveExtra && onMoveExtra && onSetCover ? (
          <PhotoStrip
            cover={{ imageSrc: look.imageSrc }}
            extras={extras}
            progress={extraProgress}
            pinCount={look.tags.length}
            onAdd={onExtraFiles}
            onRemove={onRemoveExtra}
            onMove={onMoveExtra}
            onSetCover={onSetCover}
          />
        ) : null}
        <div className="create-paper-dock create-details-dock" data-kb-dock>
          <button
            type="button"
            className="create-btn-primary"
            onClick={onContinueDetails}
            disabled={readingPhoto}
            data-blocked={hasTitle ? undefined : "true"}
          >
            Continue
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}

function ReadyStep({
  look,
  mode,
  saving,
  saveLabel,
  onStep,
  onPublish,
  onSaveDraft,
  onCancel,
  onEditCrop,
  draftNote,
  guest,
}: PhoneCreateProps) {
  const pieces = pieceLine(look);
  const who = look.creator?.trim() ?? "";
  const kicker = pieces && who ? `${pieces} · ${who}` : pieces || who || "No pieces yet";
  const editing = mode === "edit";
  return (
    <div className="create-paper">
      <header className="create-paper-bar">
        <button type="button" className="create-paper-back" onClick={() => (editing ? onCancel() : onStep("details"))}>
          <ChevronLeft className="size-[18px]" strokeWidth={1.75} />
          Back
        </button>
        <h1 className="create-paper-title">{editing ? "Edit look" : "Ready"}</h1>
        <span className="w-14" />
      </header>
      <div className="create-ready-photo">
        <LookCanvas
          imageSrc={look.imageSrc}
          title={look.title}
          tags={look.tags}
          crop={look.crop}
          fit="fill"
          className="create-plate-canvas"
        />
        <button type="button" className="create-ready-open" aria-label="Pin pieces" onClick={() => onStep("pins")} />
        <div className="create-hangtag">
          <p className="create-hangtag-kicker">{kicker}</p>
          <p className="create-hangtag-title">{look.title.trim() || "Untitled"}</p>
        </div>
      </div>
      <div className="create-paper-dock create-ready-dock">
        <div className="create-ready-summary">
          <p className="create-kicker">{kicker}</p>
          <p className="create-ready-title">{look.title.trim() || "Untitled"}</p>
        </div>
        <button type="button" className="create-btn-ghost create-ready-crop" onClick={onEditCrop}>
          Edit crop
        </button>
        <button type="button" className="create-btn-primary" onClick={onPublish} disabled={saving}>
          {saving ? "Saving…" : editing ? saveLabel : "Publish"}
        </button>
        {editing ? null : (
          <button type="button" className="create-btn-ghost create-btn-draft" onClick={onSaveDraft}>
            Save draft
          </button>
        )}
        {!editing && guest ? (
          <p className="create-ready-note">Publishing and saving need an account — your look stays here.</p>
        ) : null}
        {!editing && draftNote ? (
          <p className="create-ready-note" role="status">
            {draftNote}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function CropStep({
  mode,
  look,
  cropReady,
  readingPhoto,
  cropEditing: cropEditingProp,
  outsideCropPins,
  onStep,
  onCropReady,
  onCropBase,
  onCropChange,
  onUsePhoto,
  onSkipCrop,
  onLibrary,
  onCancelCrop,
  onSaveCrop,
  onAdjustCrop,
  onKeepCrop,
  onPatch,
  uploadProgress = null,
  discardCropAsk,
  onDiscardCrop,
  onKeepEditingCrop,
}: PhoneCreateProps) {
  const cropEditing = cropEditingProp || mode === "edit";
  const title = cropEditing ? "Edit crop" : "Crop";
  return (
    <section className="create-crop-step" aria-label={title}>
      <header className="crop-header">
        {cropEditing ? (
          <span />
        ) : (
          <button type="button" className="create-paper-back" onClick={() => onStep("photo")}>
            <ChevronLeft className="size-[18px]" strokeWidth={1.75} />
            Back
          </button>
        )}
        <h1 className="create-paper-title">{title}</h1>
        {!cropEditing ? (
          <button type="button" className="crop-skip" onClick={onSkipCrop} disabled={readingPhoto || !cropReady}>
            Skip
          </button>
        ) : (
          <span />
        )}
      </header>
      <CropStage
        imageSrc={look.imageSrc}
        crop={look.crop}
        onChange={onCropChange}
        onReadyChange={onCropReady}
        onBaseChange={onCropBase}
        tags={look.tags}
        showPins={cropEditing}
      />
      <UploadProgress value={uploadProgress} />
      <div className="crop-actions">
        {cropEditing ? (
          <>
            <button type="button" className="create-btn-ghost crop-cancel" onClick={onCancelCrop}>
              Cancel
            </button>
            <button type="button" className="create-btn-primary crop-use" onClick={onSaveCrop} disabled={readingPhoto || !cropReady}>
              Save crop
            </button>
          </>
        ) : (
          <>
            <button type="button" className="create-btn-ghost crop-change" onClick={onLibrary}>
              Replace photo
            </button>
            <button
              type="button"
              className="create-btn-ghost crop-remove"
              onClick={() => onPatch({ imageSrc: "", crop: undefined })}
              disabled={readingPhoto}
            >
              Remove photo
            </button>
            <button type="button" className="create-btn-primary crop-use" onClick={onUsePhoto} disabled={readingPhoto || !cropReady}>
              Use photo
            </button>
          </>
        )}
      </div>
      {discardCropAsk ? (
        <div className="crop-outside-scrim">
          <section
            className="crop-outside-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="crop-discard-title"
            onKeyDown={(event) => {
              if (event.key === "Escape") onKeepEditingCrop?.();
            }}
          >
            <h2 id="crop-discard-title">Discard crop changes?</h2>
            <p>The crop goes back to what it was before this edit.</p>
            <div className="crop-outside-actions">
              <button type="button" className="create-btn-ghost" autoFocus onClick={onKeepEditingCrop}>
                Keep
              </button>
              <button type="button" className="create-btn-primary" onClick={onDiscardCrop}>
                Discard
              </button>
            </div>
          </section>
        </div>
      ) : null}
      {outsideCropPins?.length ? (
        <div className="crop-outside-scrim">
          <section className="crop-outside-dialog" role="dialog" aria-modal="true" aria-labelledby="crop-outside-title">
            <h2 id="crop-outside-title">{outsideCropPins.length} pieces are outside the crop</h2>
            <p>These pieces will not appear in the crop. You can adjust the crop or keep it as it is.</p>
            <ol>
              {outsideCropPins.map((number) => <li key={number}>Piece {number}</li>)}
            </ol>
            <div className="crop-outside-actions">
              <button type="button" className="create-btn-ghost" onClick={onAdjustCrop}>Adjust</button>
              <button type="button" className="create-btn-primary" onClick={onKeepCrop}>Keep crop</button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}
