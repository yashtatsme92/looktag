import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { Chip, Field } from "@/components/ds";
import { AccountSheet } from "@/components/home/account-sheet";
import { LookCanvas } from "@/components/looks/look-canvas";
import { PhotoStrip } from "@/components/looks/photo-strip";
import { MAX_GALLERY_SLIDES, MAX_LOOK_PHOTOS } from "@/lib/looks/gallery";
import { syncLookGallery, type DraftPhoto, type GalleryDraft } from "@/lib/looks/gallery-client";
import { PhoneCreate } from "@/components/looks/phone-create";
import { SuggestDialog } from "@/components/looks/suggest-dialog";
import { TagForm } from "@/components/looks/tag-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { aiStatus, searchPin, suggestPieces, type SuggestedPiece } from "@/lib/ai/suggest";
import {
  FIND_PIECES_COPY,
  findPiecesState,
  isAiQuotaError,
  isAiUnavailableMessage,
  createSessionTapQueue,
} from "@/lib/looks/find-pieces";
import {
  clearCreateResume,
  draftSavedMessage,
  persistCreateDraft,
  rememberCreateResume,
  takeCreateResume,
  type CreateResumeIntent,
} from "@/lib/looks/create-draft";
import { authEnabled } from "@/lib/auth/client";
import { resumeSource } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/runtime";
import { surfaceFrom } from "@/lib/analytics/context";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { isUnauthorized } from "@/lib/looks/api";
import { funnelUserState, recordPinAdded, recordShopResultShown } from "@/lib/looks/funnel";
import {
  recordManualPinAdded,
  recordPinSearchResolved,
  recordSuggestedPinsAdded,
} from "@/lib/looks/look-editor-funnel";
import { getMyHouse, listMyCollections } from "@/lib/labels/api";
import type { FashionCollection } from "@/lib/labels/model";
import { formatCreateUploadError, getCreateUploadPresentation } from "@/lib/looks/create-upload";
import { discardEmptyPin, initialPhoneStep, type PhoneCreateStepId } from "@/lib/looks/create-steps";
import { parseInstagramCaption } from "@/lib/looks/caption-parse";
import {
  chipKey,
  clearIgImport,
  emptyIgSession,
  linkChip,
  loadIgImport,
  prefillEmpty,
  saveIgImport,
  sessionFromParse,
  type IgImportSession,
} from "@/lib/looks/ig-import";
import type { CropRect } from "@/lib/looks/crop";
import { keepPinInsideCrop, mapCropPercentToImage, pinAtVisibleCentre } from "@/lib/looks/pin-map";
import { useCatalogStore } from "@/lib/looks/catalog";
import { imageSrcToDataUrl, cropImageDataUrl, validateLookImage } from "@/lib/looks/image";
import { compressLookPhoto } from "@/lib/looks/compress-photo";
import { UploadProgress } from "@/components/ds/upload-progress";
import { MOODS } from "@/lib/looks/moods";
import { replaceSystemOffers, tagOffers, wornLink } from "@/lib/looks/offers";
import { isHttpUrl, isProductUrl } from "@/lib/looks/retailers";
import { emptyTag, type Look, type ProductOffer, type ProductTag } from "@/lib/looks/types";
import { useChromeLayout } from "@/lib/pwa/use-wide-layout";
import { cn } from "@/lib/utils";
import { userMessage, presentFindError } from "@/lib/errors/user-message";
import { COPY, offlineNow } from "@/lib/errors/copy";

type LookEditorProps = {
  look: Look;
  onChange: (look: Look) => void;
  onSave: () => void | Promise<void>;
  /**
   * Runs before the button reads Saving. Use it for a confirm step such as
   * the username dialog so that label is not painted behind the dialog.
   * Return false to leave the button unchanged.
   */
  beforeSave?: () => boolean | Promise<boolean>;
  onCancel: () => void;
  onReset?: () => void;
  saveLabel: string;
  mode?: "create" | "edit";
  showCreatorField?: boolean;
  galleryRef?: { current: GalleryDraft | null };
};

function alignSuggestedPins(
  pieces: SuggestedPiece[],
  crop: CropRect | undefined,
  pinsAreCropRelative: boolean,
): SuggestedPiece[] {
  if (!crop || !(crop.w > 0) || !(crop.h > 0)) return pieces;
  return pieces.map((piece) => {
    const point = pinsAreCropRelative ? mapCropPercentToImage(piece, crop) : keepPinInsideCrop(piece, crop);
    return { ...piece, x: point.x, y: point.y };
  });
}

export function LookEditor({
  look,
  onChange,
  onSave,
  beforeSave,
  onCancel,
  onReset,
  saveLabel,
  mode = "create",
  showCreatorField,
  galleryRef,
}: LookEditorProps) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const igInputRef = useRef<HTMLInputElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  const focusTimer = useRef(0);
  const pendingUploadsRef = useRef(0);
  const uploadTokenRef = useRef(0);
  const lookRef = useRef(look);
  lookRef.current = look;

  const [selectedId, setSelectedId] = useState<string | null>(look.tags[0]?.id ?? null);
  const [findingPieces, setFindingPieces] = useState(false);
  const [searchingId, setSearchingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [suggestions, setSuggestions] = useState<SuggestedPiece[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [collections, setCollections] = useState<FashionCollection[]>([]);
  const [captionOpen, setCaptionOpen] = useState(Boolean(look.caption.trim()));
  const [fieldFocus, setFieldFocus] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [phoneStep, setPhoneStep] = useState<PhoneCreateStepId>(() =>
    initialPhoneStep(
      {
        imageSrc: look.imageSrc,
        title: look.title,
        tagCount: look.tags.length,
        cropDone: Boolean(look.crop),
      },
      mode,
    ),
  );
  const [cropBase, setCropBase] = useState<CropRect | null>(look.crop ?? null);
  const [photoReady, setPhotoReady] = useState(false);
  const [visibleCropWindow, setVisibleCropWindow] = useState<CropRect | null>(null);
  const visibleCropRef = useRef<CropRect | null>(null);
  visibleCropRef.current = visibleCropWindow;
  const [cropReady, setCropReady] = useState(false);
  const [cropEditing, setCropEditing] = useState(false);
  const [outsideCropPins, setOutsideCropPins] = useState<number[] | null>(null);
  const [extras, setExtras] = useState<DraftPhoto[]>(() =>
    (look.gallery ?? []).map((slide) => ({
      key: slide.id,
      id: slide.id,
      imageSrc: slide.imageSrc,
      crop: slide.crop,
      images: slide.images,
    })),
  );
  const [extraProgress, setExtraProgress] = useState<Record<string, number | null>>({});
  const galleryDirty = useRef(false);
  const [discardCropAsk, setDiscardCropAsk] = useState(false);
  const cropOriginalRef = useRef<CropRect | undefined>(undefined);
  const cropReturnStepRef = useRef<PhoneCreateStepId>("publish");
  const [suggestNote, setSuggestNote] = useState<string | null>(null);
  const [ig, setIg] = useState<IgImportSession | null>(null);
  const [igPaste, setIgPaste] = useState("");
  const igRef = useRef<IgImportSession | null>(null);
  const igPasteRef = useRef("");
  const igParseSig = useRef("");
  igRef.current = ig;
  igPasteRef.current = igPaste;
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountIntent, setAccountIntent] = useState<CreateResumeIntent>("publish");
  const [aiOn, setAiOn] = useState<boolean | null>(null);
  const [aiStatusPending, setAiStatusPending] = useState(true);
  const [quotaHit, setQuotaHit] = useState(false);
  const [providerError, setProviderError] = useState(false);
  const [findMessage, setFindMessage] = useState<string | null>(null);
  const [titleError, setTitleError] = useState(false);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const chrome = useChromeLayout();
  const phone = true;
  const { user, isPending } = useCurrentUserState();
  const searchPayload = useCatalogStore((s) => s.searchPayload);
  const selectedTag = look.tags.find((tag) => tag.id === selectedId) ?? null;

  useEffect(() => {
    setHydrated(true);
    if (mode !== "create") return;
    const saved = loadIgImport();
    if (!saved?.active || !lookRef.current.imageSrc) {
      if (saved && !lookRef.current.imageSrc) clearIgImport();
      return;
    }
    igRef.current = saved;
    setIg(saved);
    if (saved.stage === "caption") setPhoneStep("caption");
  }, [mode]);

  useEffect(() => {
    if (!galleryRef) return;
    galleryRef.current = { slides: extras, dirty: galleryDirty.current };
  }, [extras, galleryRef]);

  useEffect(() => {
    let alive = true;
    void aiStatus()
      .then((status) => {
        if (alive) setAiOn(Boolean(status?.available));
      })
      .catch(() => {
        if (alive) setAiOn(null);
      })
      .finally(() => {
        if (alive) setAiStatusPending(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const findState = findPiecesState({
    aiAvailable: aiOn,
    statusPending: aiStatusPending,
    authEnabled,
    signedIn: Boolean(user),
    quotaHit,
    providerError,
  });

  // After sign-in from the Create account sheet, resume the tapped action once (#203 A2/B4).
  useEffect(() => {
    if (!user || !hydrated) return;
    const intent = takeCreateResume();
    if (!intent) return;
    track("auth_action_resumed", { source: resumeSource(intent) });
    const id = window.setTimeout(() => {
      if (intent === "find") {
        setPhoneStep("pins");
        void handleFindPieces();
      } else if (intent === "publish") {
        setPhoneStep("publish");
        void handleSave();
      } else {
        setPhoneStep("publish");
        keepDraft();
      }
    }, 0);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, hydrated]);

  useEffect(() => {
    let alive = true;
    void getMyHouse()
      .then(async (house) => {
        if (!house || house.status !== "approved") return;
        const rows = await listMyCollections();
        if (alive) setCollections(rows);
      })
      .catch(() => {
        if (alive) setCollections([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (selectedId && look.tags.some((tag) => tag.id === selectedId)) return;
    setSelectedId(look.tags[0]?.id ?? null);
  }, [look.tags, selectedId]);

  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      if (lookRef.current.imageSrc) return;
      const file = [...(event.clipboardData?.files ?? [])].find((item) => item.type.startsWith("image/"));
      if (!file) return;
      event.preventDefault();
      void handleFile(file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!selectedId) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const step = event.shiftKey ? 5 : 2;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        nudgeTag(selectedId, -step, 0);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        nudgeTag(selectedId, step, 0);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        nudgeTag(selectedId, 0, -step);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        nudgeTag(selectedId, 0, step);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  function patch(partial: Partial<Look>) {
    onChange({ ...lookRef.current, ...partial, updatedAt: Date.now() });
  }

  function commitIg(next: IgImportSession | null) {
    igRef.current = next;
    setIg(next);
    if (next?.active) saveIgImport(next);
    else clearIgImport();
  }

  function runIgParse(trackIt: boolean) {
    const session = igRef.current;
    if (!session?.active) return;
    const text = igPasteRef.current;
    if (!text.trim()) {
      if (trackIt) {
        commitIg({ ...session, title: "", cleanedCaption: "", suggestions: [], links: [], armedId: null });
      }
      return;
    }
    const result = parseInstagramCaption(text);
    if (trackIt) {
      const sig = `${text.trim().length}:${result.suggestions.length}:${result.links.length}:${result.title.length}`;
      if (igParseSig.current !== sig) {
        igParseSig.current = sig;
        track("ig_caption_parsed", { result: result.suggestions.length ? "ok" : "empty", source: "create" });
      }
    }
    commitIg(sessionFromParse(igRef.current ?? session, result));
  }

  async function handleFile(file: File): Promise<boolean> {
    if (offlineNow()) {
      setPhotoError(COPY.offline);
      toast.error(COPY.offline);
      return false;
    }
    const token = uploadTokenRef.current + 1;
    uploadTokenRef.current = token;
    pendingUploadsRef.current += 1;
    setPhotoError(null);
    setReadingPhoto(true);
    setUploadProgress(0);
    const timeout = window.setTimeout(() => {
      if (uploadTokenRef.current !== token) return;
      uploadTokenRef.current += 1;
      setPhotoError(formatCreateUploadError("That photo took too long. Choose another photo and try again."));
      setUploadProgress(null);
      pendingUploadsRef.current = Math.max(0, pendingUploadsRef.current - 1);
      setReadingPhoto(pendingUploadsRef.current > 0);
    }, 10_000);
    try {
      validateLookImage(file);
      const imageSrc = await compressLookPhoto(file, (percent) => {
        if (uploadTokenRef.current === token) setUploadProgress(percent);
      });
      if (uploadTokenRef.current !== token) return false;
      setUploadProgress(100);
      patch({ imageSrc, crop: undefined });
      setCropBase(null);
      setCropReady(false);
      setCropEditing(false);
      setOutsideCropPins(null);
      if (phone) setPhoneStep("crop");
      window.setTimeout(() => {
        if (uploadTokenRef.current === token) setUploadProgress(null);
      }, 150);
      return true;
    } catch (error) {
      if (uploadTokenRef.current !== token) return false;
      const message = userMessage(error, COPY.photoUpload);
      setPhotoError(message);
      setUploadProgress(null);
      toast.error(message);
      return false;
    } finally {
      window.clearTimeout(timeout);
      if (uploadTokenRef.current === token) {
        pendingUploadsRef.current = Math.max(0, pendingUploadsRef.current - 1);
        setReadingPhoto(pendingUploadsRef.current > 0);
      }
    }
  }

  async function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    await handleFile(file);
  }

  async function handleIgFiles(files: FileList | File[] | null) {
    if (!files?.length) return;
    const all = Array.from(files);
    const chosen = all.slice(0, MAX_LOOK_PHOTOS);
    if (all.length > MAX_LOOK_PHOTOS) toast.error("A look can have 6 photos.");
    const cover = chosen[0];
    if (!cover) return;
    const ok = await handleFile(cover);
    if (!ok) return;
    commitIg(emptyIgSession());
    setIgPaste("");
    igParseSig.current = "";
    if (chosen.length > 1) await handleExtraFiles(chosen.slice(1), { replace: true });
    else {
      galleryDirty.current = true;
      setExtras([]);
    }
  }

  function startIgImport() {
    const width = window.innerWidth;
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    track("ig_import_started", {
      surface: surfaceFrom({ width, standalone }),
      signed_in: Boolean(user),
    });
    igInputRef.current?.click();
  }

  async function handleExtraFiles(files: FileList | File[] | null, opts?: { replace?: boolean }) {
    if (!files?.length) {
      if (opts?.replace) setExtras([]);
      return;
    }
    const room = opts?.replace ? MAX_GALLERY_SLIDES : MAX_GALLERY_SLIDES - extras.length;
    if (room <= 0) {
      toast.error("A look can have 6 photos.");
      return;
    }
    const chosen = Array.from(files).slice(0, room);
    if (files.length > room) toast.error("A look can have 6 photos.");
    const added: DraftPhoto[] = [];
    if (opts?.replace) setExtras([]);
    for (const file of chosen) {
      const key = crypto.randomUUID();
      setExtraProgress((current) => ({ ...current, [key]: 0 }));
      try {
        validateLookImage(file);
        const imageSrc = await compressLookPhoto(file, (percent) => {
          setExtraProgress((current) => ({ ...current, [key]: percent }));
        });
        galleryDirty.current = true;
        if (opts?.replace) added.push({ key, imageSrc });
        else setExtras((current) => [...current, { key, imageSrc }]);
      } catch (error) {
        toast.error(userMessage(error, COPY.photoUpload));
      } finally {
        setExtraProgress((current) => ({ ...current, [key]: null }));
      }
    }
    if (opts?.replace) setExtras(added);
  }

  function removeExtra(key: string) {
    galleryDirty.current = true;
    setExtras((current) => current.filter((slide) => slide.key !== key));
  }

  function moveExtra(from: number, to: number) {
    galleryDirty.current = true;
    setExtras((current) => {
      const next = current.slice();
      const [item] = next.splice(from, 1);
      if (!item) return current;
      next.splice(to, 0, item);
      return next;
    });
  }

  async function setCover(key: string, pins: "move" | "clear") {
    const extra = extras.find((slide) => slide.key === key);
    const current = lookRef.current;
    if (!extra) return;
    const heroStored = Boolean(current.imageSrc) && !current.imageSrc.startsWith("data:");
    const extraStored = Boolean(extra.id) && !extra.imageSrc.startsWith("data:");
    if (heroStored && (extraStored || extra.imageSrc.startsWith("data:"))) {
      const slideId = extra.id ?? crypto.randomUUID();
      const slides = extras.map((slide) => (slide.key === key ? { ...slide, id: slideId } : slide));
      try {
        const next = await syncLookGallery(current.id, slides, { heroSlideId: slideId, pins });
        galleryDirty.current = false;
        onChange(next);
        setExtras(
          (next.gallery ?? []).map((slide) => ({
            key: slide.id,
            id: slide.id,
            imageSrc: slide.imageSrc,
            crop: slide.crop,
            images: slide.images,
          })),
        );
        if (pins === "move") setPhoneStep("pins");
      } catch (error) {
        toast.error(userMessage(error, "Could not set the cover."));
      }
      return;
    }
    galleryDirty.current = true;
    setExtras(extras.map((slide) => (
      slide.key === key
        ? { key: crypto.randomUUID(), imageSrc: current.imageSrc, crop: current.crop, images: current.images }
        : slide
    )));
    onChange({
      ...current,
      imageSrc: extra.imageSrc,
      crop: extra.crop,
      images: extra.images,
      tags: pins === "clear" ? [] : current.tags,
      updatedAt: Date.now(),
    });
    if (pins === "move") setPhoneStep("pins");
  }

  const handlePhotoReady = useCallback((ready: boolean) => {
    setPhotoReady(ready);
    if (!ready) {
      visibleCropRef.current = null;
      setVisibleCropWindow(null);
    }
  }, []);

  const handleVisibleCrop = useCallback((crop: CropRect | null) => {
    visibleCropRef.current = crop;
    setVisibleCropWindow(crop);
  }, []);

  function addTag(x: number, y: number) {
    const session = igRef.current;
    const chip = session?.armedId ? session.suggestions.find((item) => item.id === session.armedId) : undefined;
    let tag = emptyTag(clampPin(x), clampPin(y));
    if (chip) tag = prefillEmpty(tag, chip);
    setSelectedId(tag.id);
    const tags = phoneStep === "piece"
      ? discardEmptyPin(lookRef.current.tags, selectedId)
      : lookRef.current.tags;
    patch({ tags: [...tags, tag] });
    if (chip && session) {
      const key = chipKey(chip);
      commitIg({
        ...session,
        suggestions: session.suggestions.filter((item) => item.id !== chip.id),
        dismissed: session.dismissed.includes(key) ? session.dismissed : [...session.dismissed, key],
        armedId: null,
      });
    }
    // A new pin opens its piece card (right pane on desktop) instead of stacking silently (#203).
    setSuggestNote(null);
    setPhoneStep("piece");
    recordManualPinAdded(recordPinAdded, {
      chrome,
      lookId: lookRef.current.id,
      userId: lookRef.current.userId,
    });
  }

  function moveTag(id: string, x: number, y: number) {
    patch({
      tags: lookRef.current.tags.map((tag) =>
        tag.id === id ? { ...tag, x: clampPin(x), y: clampPin(y) } : tag,
      ),
    });
  }

  function nudgeTag(id: string, dx: number, dy: number) {
    const tag = lookRef.current.tags.find((item) => item.id === id);
    if (!tag) return;
    moveTag(id, tag.x + dx, tag.y + dy);
  }

  function updateTag(next: Look["tags"][number]) {
    patch({
      tags: lookRef.current.tags.map((tag) => (tag.id === next.id ? next : tag)),
    });
  }

  function removeTag(id: string) {
    const tags = lookRef.current.tags.filter((tag) => tag.id !== id);
    setSelectedId(tags[0]?.id ?? null);
    patch({ tags });
    if (phone) setPhoneStep("pins");
  }

  // A tap that lands while the session is still loading runs once it resolves, instead of being dropped.
  const tapQueueRef = useRef(createSessionTapQueue());
  useEffect(() => {
    const intent = tapQueueRef.current.flush(isPending);
    if (intent === "publish") requestPublish();
    else if (intent === "draft") requestDraft();
    else if (intent === "find") requestFind();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPending, user?.id]);

  function openAccount(intent: CreateResumeIntent) {
    if (tapQueueRef.current.tap(intent, isPending)) {
      toast.message("Checking your account…");
      return;
    }
    rememberCreateResume(intent);
    setAccountIntent(intent);
    setAccountOpen(true);
  }

  function requestFind() {
    if (findState === "unavailable" || findState === "checking") {
      if (findState === "unavailable") track("find_pieces_used", { result: "unavailable" });
      return;
    }
    if (findState === "gated") {
      track("find_pieces_used", { result: "gated" });
      openAccount("find");
      return;
    }
    if (findState === "quota") {
      track("find_pieces_used", { result: "quota" });
      setFindMessage(FIND_PIECES_COPY.quota);
      return;
    }
    void handleFindPieces();
  }

  async function handleFindPieces() {
    const src = lookRef.current.imageSrc;
    if (!src) {
      toast.error("Add a photo first.");
      return;
    }
    setFindMessage(null);
    setFindingPieces(true);
    try {
      const crop = phone ? lookRef.current.crop : undefined;
      let imageDataUrl = await imageSrcToDataUrl(src);
      let pinsAreCropRelative = false;
      if (crop && crop.w > 0 && crop.h > 0) {
        try {
          imageDataUrl = await cropImageDataUrl(imageDataUrl, crop);
          pinsAreCropRelative = true;
        } catch {
          pinsAreCropRelative = false;
        }
      }
      const result = await suggestPieces({ data: { imageDataUrl, search: searchPayload() } });
      if (!result.ok) {
        if (isAiUnavailableMessage(result.error)) {
          setProviderError(true);
          track("find_pieces_used", { result: "unavailable" });
          return;
        }
        setFindMessage(presentFindError(result.error));
        return;
      }
      const pieces = alignSuggestedPins(result.pieces, crop, pinsAreCropRelative);
      if (pieces.length === 0) {
        setSuggestNote(FIND_PIECES_COPY.empty);
        return;
      }
      track("find_pieces_used", { result: "ok" });
      if (phone) {
        pinSuggestions(pieces, { note: true });
        return;
      }
      setSuggestions(pieces);
      setSuggestOpen(true);
    } catch (error) {
      if (isUnauthorized(error)) {
        track("find_pieces_used", { result: "gated" });
        openAccount("find");
        return;
      }
      if (isAiQuotaError(error)) {
        setQuotaHit(true);
        track("find_pieces_used", { result: "quota" });
        setFindMessage(FIND_PIECES_COPY.quota);
        return;
      }
      const message = userMessage(error, COPY.findUnavailable);
      if (isAiUnavailableMessage(message)) {
        setProviderError(true);
        track("find_pieces_used", { result: "unavailable" });
      } else setFindMessage(message);
    } finally {
      setFindingPieces(false);
    }
  }

  async function handleSearchPin(tag: ProductTag) {
    const hint = [tag.brand, tag.name].filter(Boolean).join(" ").trim();
    setSearchingId(tag.id);
    try {
      const imageDataUrl = look.imageSrc ? await imageSrcToDataUrl(look.imageSrc) : undefined;
      if (hint.length < 2 && !imageDataUrl) {
        toast.error(COPY.namePiece);
        return;
      }
      const result = await searchPin({
        data: {
          x: tag.x,
          y: tag.y,
          hint,
          imageDataUrl,
          search: searchPayload(),
        },
      });
      if (!result.ok) {
        toast.error(userMessage(result.error, COPY.searchFailed));
        return;
      }
      updateTag(
        replaceSystemOffers(
          {
            ...tag,
            name: tag.name.trim() ? tag.name : result.name,
            brand: tag.brand.trim() ? tag.brand : result.brand,
          },
          result.offers.map(toOffer),
        ),
      );
      if (result.offers.length > 0) {
        recordPinSearchResolved(recordShopResultShown, {
          chrome,
          lookId: lookRef.current.id,
          offers: result.offers,
          tagId: tag.id,
          userId: lookRef.current.userId,
        });
      }
      toast.success(result.offers.length === 1 ? "Found 1 live listing" : `Found ${result.offers.length} shops.`);
    } catch (error) {
      if (isUnauthorized(error)) {
        toast.error("Sign in to search shops.");
        return;
      }
      toast.error(userMessage(error, COPY.searchFailed));
    } finally {
      setSearchingId(null);
    }
  }

  function pinSuggestions(pieces: SuggestedPiece[], opts?: { note?: boolean }) {
    const current = lookRef.current;
    const tags = pieces.map((piece) => {
      const tag = emptyTag(piece.x, piece.y);
      tag.name = piece.name;
      tag.brand = piece.brand;
      tag.offers = piece.offers.map(toOffer);
      return tag;
    });
    const first = tags[0];
    if (first) setSelectedId(first.id);
    patch({ tags: [...current.tags, ...tags] });
    if (tags.length > 0) {
      recordSuggestedPinsAdded(recordPinAdded, {
        chrome,
        count: tags.length,
        lookId: current.id,
        userId: current.userId,
      });
    }
    if (opts?.note) {
      setSuggestNote(tags.length === 1 ? "1 suggested · tap to edit" : `${tags.length} suggested · tap to edit`);
      if (phone) setPhoneStep("pins");
      return;
    }
    toast.success(tags.length === 1 ? "Pinned 1 piece" : `Pinned ${tags.length} pieces`);
  }

  function acceptSuggestions(pieces: SuggestedPiece[]) {
    pinSuggestions(pieces);
  }

  async function handleSave() {
    if (!look.imageSrc) {
      toast.error("Add a photo before saving.");
      return;
    }
    if (!look.title.trim()) {
      track("title_missing_blocked");
      toast.error("Give the look a name.");
      return;
    }
    const links = look.tags.flatMap((tag) => {
      const worn = wornLink(tag)?.url ?? "";
      return [...tagOffers(tag).map((offer) => offer.url), worn].filter(Boolean);
    });
    const broken = links.find((url) => !isHttpUrl(url));
    if (broken) {
      toast.error(COPY.httpsLink);
      return;
    }
    const homepage = links.find((url) => !isProductUrl(url));
    if (homepage) {
      toast.error(COPY.productNotHome);
      return;
    }
    if (offlineNow()) {
      toast.error(COPY.offline);
      return;
    }
    if (beforeSave) {
      const ready = await beforeSave();
      if (!ready) return;
    }
    setSaving(true);
    try {
      await onSave();
    } finally {
      setSaving(false);
    }
  }

  const studio = Boolean(look.imageSrc);
  const shownStep: PhoneCreateStepId = look.imageSrc ? phoneStep : "photo";

  function addPinAtVisibleCentre() {
    const visible = visibleCropRef.current;
    if (!photoReady || !visible) return;
    const centre = pinAtVisibleCentre(visible);
    addTag(centre.x, centre.y);
  }

  function finishPins() {
    setSuggestNote(null);
    setPhoneStep(mode === "edit" ? "publish" : "details");
  }

  function changePhoneStep(step: PhoneCreateStepId) {
    if (phoneStep === "piece" && step !== "piece") {
      patch({ tags: discardEmptyPin(lookRef.current.tags, selectedId) });
      setSelectedId(null);
    }
    setPhoneStep(step);
  }

  function editCrop() {
    cropOriginalRef.current = lookRef.current.crop;
    cropReturnStepRef.current = phoneStep;
    setCropBase(lookRef.current.crop ?? null);
    setCropEditing(true);
    setCropReady(false);
    setPhoneStep("crop");
  }

  function cancelCrop() {
    const original = cropOriginalRef.current;
    const changed = JSON.stringify(lookRef.current.crop) !== JSON.stringify(original);
    if (changed) {
      setDiscardCropAsk(true);
      return;
    }
    closeCrop(false);
  }

  function closeCrop(discard: boolean) {
    const original = cropOriginalRef.current;
    if (discard) patch({ crop: original });
    setDiscardCropAsk(false);
    setOutsideCropPins(null);
    setCropBase(original ?? null);
    setCropEditing(false);
    setPhoneStep(cropReturnStepRef.current);
  }

  function saveCrop() {
    const crop = lookRef.current.crop ?? cropBase;
    if (crop) {
      const outside = lookRef.current.tags.flatMap((tag, index) => {
        const x = tag.x / 100;
        const y = tag.y / 100;
        return x < crop.x || x > crop.x + crop.w || y < crop.y || y > crop.y + crop.h
          ? [index + 1]
          : [];
      });
      if (outside.length) {
        setOutsideCropPins(outside);
        return;
      }
      patch({ crop });
    }
    finishCropEdit();
  }

  function finishCropEdit() {
    setOutsideCropPins(null);
    setCropEditing(false);
    setPhoneStep(cropReturnStepRef.current);
  }

  function adjustCrop() {
    setOutsideCropPins(null);
  }

  function finishCropToPins() {
    const session = igRef.current;
    if (session?.active && session.stage === "caption") {
      setPhoneStep("caption");
      return;
    }
    setPhoneStep("pins");
  }

  function usePhoto() {
    if (lookRef.current.crop ?? cropBase) patch({ crop: lookRef.current.crop ?? cropBase ?? undefined });
    setCropEditing(false);
    setSuggestNote(null);
    finishCropToPins();
  }

  function skipCrop() {
    if (!cropBase) return;
    patch({ crop: cropBase });
    setCropEditing(false);
    setSuggestNote(null);
    finishCropToPins();
  }

  function reachPins(source: "caption" | "skipped") {
    const session = igRef.current ?? emptyIgSession();
    if (!session.draftTracked) track("ig_import_draft_created", { source });
    const next: IgImportSession = source === "skipped"
      ? { ...emptyIgSession(), active: true, stage: "pins", draftTracked: true }
      : { ...session, active: true, stage: "pins", draftTracked: true };
    commitIg(next);
    setPhoneStep("pins");
  }

  function continueDetails() {
    if (!look.title.trim()) {
      track("title_missing_blocked");
      setTitleError(true);
      document.getElementById("create-title")?.focus();
      return;
    }
    setTitleError(false);
    setPhoneStep("publish");
  }

  function needsAccount() {
    return authEnabled && !user;
  }

  function requestPublish() {
    if (needsAccount()) {
      openAccount("publish");
      return;
    }
    void handleSave();
  }

  function requestDraft() {
    if (needsAccount()) {
      openAccount("draft");
      return;
    }
    keepDraft();
  }

  // Drafts live in this browser tab only — say exactly what was kept (#203 draft honesty).
  function keepDraft() {
    const result = draftSavedMessage(persistCreateDraft({ ...lookRef.current, updatedAt: Date.now() }));
    setDraftNote(result.text);
    if (result.ok) {
      track("draft_saved");
      toast.success("Draft kept in this tab");
    } else toast.error(result.text);
  }

  return (
    <div
      className="look-studio"
      data-step={phone ? shownStep : studio ? "pins" : "photo"}
      data-plate={
        phone
          ? shownStep === "pins" || shownStep === "piece"
            ? "bleed"
            : "paper"
          : undefined
      }
      data-chrome={chrome}
      data-keyboard={fieldFocus ? "open" : "closed"}
      data-hydrated={hydrated ? "true" : "false"}
    >
      {phone ? (
        <PhoneCreate
          look={look}
          mode={mode}
          step={shownStep}
          selectedId={selectedId}
          finding={findingPieces}
          suggestNote={suggestNote}
          saving={saving}
          readingPhoto={readingPhoto}
          uploadProgress={uploadProgress}
          photoError={photoError}
          dragOver={dragOver}
          saveLabel={saveLabel}
          onStep={changePhoneStep}
          cropBase={cropBase}
          cropReady={cropReady}
          cropEditing={cropEditing}
          outsideCropPins={outsideCropPins}
          onCropReady={setCropReady}
          onCropBase={(crop) => setCropBase(crop)}
          onCropChange={(crop) => patch({ crop })}
          onUsePhoto={usePhoto}
          onSkipCrop={skipCrop}
          onEditCrop={editCrop}
          onCancelCrop={cancelCrop}
          discardCropAsk={discardCropAsk}
          onDiscardCrop={() => closeCrop(true)}
          onKeepEditingCrop={() => setDiscardCropAsk(false)}
          onSaveCrop={saveCrop}
          onAdjustCrop={adjustCrop}
          onKeepCrop={finishCropEdit}
          onPatch={patch}
          onSelect={(id) => {
            if (!id) return;
            if (phoneStep === "piece" && id !== selectedId) {
              patch({ tags: discardEmptyPin(lookRef.current.tags, selectedId) });
            }
            setSelectedId(id);
            setPhoneStep("piece");
          }}
          onAddTag={addTag}
          onMoveTag={moveTag}
          onUpdateTag={updateTag}
          onRemoveTag={removeTag}
          onFind={requestFind}
          findState={findState}
          findMessage={findMessage}
          titleError={titleError}
          onTitleErrorClear={() => setTitleError(false)}
          draftNote={draftNote}
          guest={needsAccount()}
          onAddPin={() => {
            if (igRef.current?.armedId) {
              const visible = visibleCropRef.current;
              const centre = visible ? pinAtVisibleCentre(visible) : { x: 50, y: 50 };
              addTag(centre.x, centre.y);
              return;
            }
            addPinAtVisibleCentre();
          }}
          photoReady={photoReady && Boolean(visibleCropWindow)}
          onPhotoReady={handlePhotoReady}
          onVisibleCrop={handleVisibleCrop}
          onDonePins={finishPins}
          onContinueDetails={continueDetails}
          onPublish={requestPublish}
          onSaveDraft={requestDraft}
          onCancel={onCancel}
          onReset={() => {
            commitIg(null);
            setIgPaste("");
            onReset?.();
          }}
          onDragOver={setDragOver}
          onFiles={handleFiles}
          onCamera={() => cameraRef.current?.click()}
          onLibrary={() => libraryRef.current?.click()}
          igActive={Boolean(ig?.active)}
          igPaste={igPaste}
          igTitle={ig?.title ?? ""}
          igCaption={ig?.cleanedCaption ?? ""}
          igSuggestions={ig?.suggestions ?? []}
          igLinks={ig?.links ?? []}
          igArmedId={ig?.armedId ?? null}
          onImportInstagram={mode === "create" ? startIgImport : undefined}
          onIgPaste={setIgPaste}
          onIgParse={() => runIgParse(false)}
          onIgCommit={() => runIgParse(true)}
          onIgSkip={() => reachPins("skipped")}
          onIgContinue={() => {
            runIgParse(true);
            reachPins("caption");
          }}
          onIgUseTitle={() => {
            const title = igRef.current?.title ?? "";
            if (!title || lookRef.current.title.trim()) return;
            patch({ title });
          }}
          onIgUseCaption={() => {
            const caption = igRef.current?.cleanedCaption ?? "";
            if (!caption || lookRef.current.caption.trim()) return;
            patch({ caption });
          }}
          onIgArm={(id) => {
            const session = igRef.current;
            if (!session) return;
            commitIg({ ...session, armedId: id });
          }}
          onIgDismiss={(id) => {
            const session = igRef.current;
            if (!session) return;
            const chip = session.suggestions.find((item) => item.id === id);
            if (!chip) return;
            const key = chipKey(chip);
            commitIg({
              ...session,
              suggestions: session.suggestions.filter((item) => item.id !== id),
              dismissed: session.dismissed.includes(key) ? session.dismissed : [...session.dismissed, key],
              armedId: session.armedId === id ? null : session.armedId,
            });
          }}
          onIgPlace={() => {
            const visible = visibleCropRef.current;
            const centre = visible ? pinAtVisibleCentre(visible) : { x: 50, y: 50 };
            addTag(centre.x, centre.y);
          }}
          onIgUseLink={(url) => {
            const session = igRef.current;
            if (!session) return;
            const chip = linkChip(url, session.suggestions);
            if (!chip) return;
            commitIg({ ...session, suggestions: [...session.suggestions, chip].slice(0, 8) });
          }}
          onIgBack={() => {
            const session = igRef.current;
            if (session) commitIg({ ...session, stage: "caption" });
            setPhoneStep("caption");
          }}
          extras={extras}
          extraProgress={extraProgress}
          onExtraFiles={(files) => void handleExtraFiles(files)}
          onRemoveExtra={removeExtra}
          onMoveExtra={moveExtra}
          onSetCover={(key, pins) => void setCover(key, pins)}
        />
      ) : studio ? (
        <div className="look-studio-body mt-1">
          <div className="look-studio-frame">
            <LookCanvas
              imageSrc={look.imageSrc}
              title={look.title}
              tags={look.tags}
              crop={look.crop}
              selectedId={selectedId}
              editable
              fit="fill"
              className="look-studio-canvas"
              onSelect={setSelectedId}
              onAddTag={addTag}
              onMoveTag={moveTag}
              onPickImage={() => libraryRef.current?.click()}
            />
            {look.tags.length === 0 ? (
              <p className="look-studio-hint">Tap a piece on the photo to pin it</p>
            ) : (
              <p className="look-studio-hint">Drag a pin to place it</p>
            )}
            <button
              type="button"
              className="look-studio-replace"
              onClick={() => libraryRef.current?.click()}
            >
              Replace
            </button>
            <PhotoStrip
              cover={{ imageSrc: look.imageSrc }}
              extras={extras}
              progress={extraProgress}
              pinCount={look.tags.length}
              onAdd={(files) => void handleExtraFiles(files)}
              onRemove={removeExtra}
              onMove={moveExtra}
              onSetCover={(key, pins) => void setCover(key, pins)}
            />
          </div>

          <div
            ref={trayRef}
            className="look-studio-tray"
            onFocusCapture={(event) => {
              const el = event.target as HTMLElement;
              if (!el.matches("input, textarea")) return;
              window.clearTimeout(focusTimer.current);
              setFieldFocus(true);
            }}
            onBlurCapture={() => {
              window.clearTimeout(focusTimer.current);
              focusTimer.current = window.setTimeout(() => {
                const active = document.activeElement;
                if (
                  trayRef.current?.contains(active) &&
                  active instanceof HTMLElement &&
                  active.matches("input, textarea")
                ) {
                  return;
                }
                setFieldFocus(false);
              }, 120);
            }}
          >
            {!phone && selectedTag ? (
              <PinNudge
                x={selectedTag.x}
                y={selectedTag.y}
                onNudge={(dx, dy) => nudgeTag(selectedTag.id, dx, dy)}
              />
            ) : null}

            <label className="sr-only" htmlFor="look-title">
              Look title
            </label>
            <Input
              id="look-title"
              className="look-studio-title"
              value={look.title}
              placeholder="Name this look"
              autoComplete="off"
              onChange={(event) => patch({ title: event.target.value })}
            />

            <div className="chip-scroll -mx-1 overflow-x-auto px-1">
              <div className="flex w-max gap-2">
                {MOODS.map((mood) => {
                  const on = look.moods?.includes(mood.id) ?? false;
                  return (
                    <Chip
                      key={mood.id}
                      selected={on}
                      onClick={() => {
                        const current = look.moods ?? [];
                        patch({
                          moods: on ? current.filter((id) => id !== mood.id) : [...current, mood.id],
                        });
                      }}
                    >
                      {mood.label}
                    </Chip>
                  );
                })}
              </div>
            </div>

            {collections.length > 0 ? (
              <div className="chip-scroll -mx-1 overflow-x-auto px-1">
                <div className="flex w-max gap-2">
                  <Chip selected={!look.collectionId} onClick={() => patch({ collectionId: undefined })}>
                    No collection
                  </Chip>
                  {collections.map((collection) => (
                    <Chip
                      key={collection.id}
                      selected={look.collectionId === collection.id}
                      onClick={() => patch({ collectionId: collection.id })}
                    >
                      {collection.name}
                    </Chip>
                  ))}
                </div>
              </div>
            ) : null}

            {look.tags.length === 0 ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm text-muted-foreground">Tap each piece, or find them from the photo.</p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleFindPieces()}
                  disabled={findingPieces}
                >
                  Find all pieces
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2">
                  <div className="chip-scroll min-w-0 flex-1 overflow-x-auto">
                    <div className="flex w-max gap-2">
                      {look.tags.map((tag, index) => (
                        <Chip
                          key={tag.id}
                          selected={tag.id === selectedId}
                          onClick={() => setSelectedId(tag.id)}
                        >
                          <span className="tabular-nums opacity-60">{index + 1}</span>
                          {tag.name.trim() || `Piece ${index + 1}`}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleFindPieces()}
                    disabled={findingPieces}
                  >
                    Find more
                  </Button>
                </div>
                {selectedTag ? (
                  <TagForm
                    tag={selectedTag}
                    index={look.tags.findIndex((tag) => tag.id === selectedTag.id)}
                    compact
                    lookSrc={look.imageSrc}
                    onChange={updateTag}
                    onRemove={() => removeTag(selectedTag.id)}
                    onSearch={() => void handleSearchPin(selectedTag)}
                    searching={searchingId === selectedTag.id}
                    userState={funnelUserState(look.userId)}
                  />
                ) : (
                  <p className="text-sm text-muted-foreground">Tap a pin to name it.</p>
                )}
              </div>
            )}

            {look.caption.trim() || captionOpen ? (
              <Field label="Caption" htmlFor="look-caption">
                <Textarea
                  id="look-caption"
                  value={look.caption}
                  placeholder="Camel coat, Saturday market."
                  rows={2}
                  onChange={(event) => patch({ caption: event.target.value })}
                />
              </Field>
            ) : (
              <button
                type="button"
                className="h-11 self-start text-sm text-muted-foreground"
                onClick={() => setCaptionOpen(true)}
              >
                Add a caption
              </button>
            )}
          </div>

          <div className="look-studio-dock">
            {onReset || onCancel ? (
              <button
                type="button"
                className="h-11 shrink-0 px-1 text-sm text-muted-foreground hover:text-foreground"
                onClick={onReset ?? onCancel}
              >
                {onReset ? "Start over" : "Cancel"}
              </button>
            ) : null}
            <Button
              type="button"
              className="look-studio-save"
              onClick={() => requestPublish()}
              disabled={saving}
            >
              {saving ? "Saving…" : saveLabel}
            </Button>
          </div>
        </div>
      ) : (
        <PhotoStep
          phone={phone}
          dragOver={dragOver}
          reading={readingPhoto}
          uploadProgress={uploadProgress}
          error={photoError}
          onDragOver={setDragOver}
          onFiles={handleFiles}
          onCamera={() => cameraRef.current?.click()}
          onLibrary={() => libraryRef.current?.click()}
          guestHint={mode === "create" && showCreatorField !== false}
        />
      )}

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          void handleFiles(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={igInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          void handleIgFiles(event.target.files);
          event.target.value = "";
        }}
      />
      <input
        ref={libraryRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(event) => {
          void handleFiles(event.target.files);
          event.target.value = "";
        }}
      />

      <AccountSheet
        open={accountOpen}
        onOpenChange={(open) => {
          setAccountOpen(open);
          if (!open) clearCreateResume();
        }}
        intent={accountIntent === "find" ? undefined : accountIntent}
        next="/create"
        title={
          accountIntent === "find"
            ? FIND_PIECES_COPY.gatedTitle
            : accountIntent === "publish"
              ? "Sign in to publish"
              : "Sign in to save"
        }
        description={
          accountIntent === "find"
            ? "AI find uses paid photo search, so it needs an account. Manual pins stay free. Cancel keeps your pins."
            : "Cancel returns to Ready — your photo, pins and title stay."
        }
        primary="Continue with email"
        secondary="Cancel"
      />

      <SuggestDialog
        open={suggestOpen}
        onOpenChange={setSuggestOpen}
        pieces={suggestions}
        lookSrc={look.imageSrc}
        onAccept={acceptSuggestions}
      />
    </div>
  );
}

function clampPin(n: number) {
  return Math.min(99, Math.max(1, Math.round(n * 10) / 10));
}

function PinNudge({
  x,
  y,
  onNudge,
}: {
  x: number;
  y: number;
  onNudge: (dx: number, dy: number) => void;
}) {
  return (
    <div className="hidden items-center gap-3 md:flex" data-pin-nudge="true">
      <div className="grid grid-cols-3 gap-1">
        <span />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11"
          aria-label="Move pin up"
          onClick={() => onNudge(0, -2)}
        >
          <ChevronUp className="size-4" />
        </Button>
        <span />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11"
          aria-label="Move pin left"
          onClick={() => onNudge(-2, 0)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <span />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11"
          aria-label="Move pin right"
          onClick={() => onNudge(2, 0)}
        >
          <ChevronRight className="size-4" />
        </Button>
        <span />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11"
          aria-label="Move pin down"
          onClick={() => onNudge(0, 2)}
        >
          <ChevronDown className="size-4" />
        </Button>
        <span />
      </div>
      <p className="text-xs tabular-nums text-muted-foreground">
        {Math.round(x)}% · {Math.round(y)}%
      </p>
    </div>
  );
}

function PhotoStep({
  phone,
  dragOver,
  reading,
  uploadProgress,
  error,
  onDragOver,
  onFiles,
  onCamera,
  onLibrary,
  guestHint,
}: {
  phone: boolean;
  dragOver: boolean;
  reading: boolean;
  uploadProgress: number | null;
  error: string | null;
  onDragOver: (over: boolean) => void;
  onFiles: (files: FileList | null) => void | Promise<void>;
  onCamera: () => void;
  onLibrary: () => void;
  guestHint?: boolean;
}) {
  const copy = getCreateUploadPresentation({ phone, reading });
  const errorMessage = formatCreateUploadError(error);
  const primaryAction = copy.primaryAction === "camera" ? onCamera : onLibrary;
  const secondaryAction = copy.primaryAction === "camera" ? onLibrary : onCamera;

  return (
    <div className="look-studio-body">
      <div
        className={cn(
          "flex flex-1 flex-col items-center justify-center rounded-xl bg-muted px-6 py-10 text-center transition-[box-shadow,background-color] duration-150",
          dragOver && "bg-accent shadow-[var(--shadow-border-hover)]",
        )}
        onDragOver={(event) => {
          if (reading) return;
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          onDragOver(true);
        }}
        onDragLeave={() => onDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          onDragOver(false);
          if (reading) return;
          if (!event.dataTransfer.files.length) return;
          void onFiles(event.dataTransfer.files);
        }}
      >
        <span className="flex size-14 items-center justify-center rounded-full bg-card text-foreground shadow-[var(--shadow-border)]">
          <ImagePlus className="size-5" />
        </span>
        <p className="ds-display mt-5 text-display">{copy.title}</p>
        <p className="mt-2 max-w-56 text-sm text-muted-foreground">
          {copy.body}
        </p>
        {errorMessage ? (
          <p className="mt-3 max-w-64 text-sm text-destructive" role="alert">
            {errorMessage}
          </p>
        ) : null}
        <UploadProgress value={uploadProgress} />
        {guestHint ? (
          <p className="mt-3 text-sm text-muted-foreground">Sign in to find pieces or to publish.</p>
        ) : null}
      </div>

      <div className="look-studio-dock">
        <Button type="button" onClick={primaryAction} disabled={reading}>
          {copy.primaryAction === "camera" ? <Camera className="size-4" /> : <ImagePlus className="size-4" />}
          {copy.primaryLabel}
        </Button>
        <Button type="button" variant="outline" onClick={secondaryAction} disabled={reading}>
          {copy.primaryAction === "camera" ? <ImagePlus className="size-4" /> : <Camera className="size-4" />}
          {copy.secondaryLabel}
        </Button>
      </div>
    </div>
  );
}

function toOffer(row: {
  url: string;
  price: string;
  currency: string;
  retailerId: string;
  imageUrl?: string;
}): ProductOffer {
  return {
    id: crypto.randomUUID(),
    url: row.url,
    price: row.price,
    currency: row.currency || "EUR",
    retailerId: row.retailerId,
    imageUrl: row.imageUrl,
  };
}
