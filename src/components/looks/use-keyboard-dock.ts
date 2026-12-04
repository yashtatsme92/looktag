import { useEffect } from "react";
import { keyboardInset, visibleBottomY } from "@/lib/pwa/viewport";

const FIELD = "input, textarea";
const CLEARANCE = 16;
const MIN_KEYBOARD = 80;
const TOP_PIECE_FIELD = ".create-piece-name, .create-piece-retailer";
/** Title and caption sit this far above the visual viewport bottom (accessory bar and URL pill). */
const DETAILS_CLEARANCE = 120;
/** Safari's floating form accessory bar, which visualViewport does not include. */
const PIECE_ACCESSORY = 56;
const RESYNC_MS = 300;

function scrollParent(el: HTMLElement): HTMLElement | null {
  let node = el.parentElement;
  while (node) {
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === "auto" || overflow === "scroll") return node;
    node = node.parentElement;
  }
  return null;
}

function release(root: HTMLElement) {
  delete root.dataset.kb;
  delete root.dataset.kbPhoto;
  root.style.removeProperty("--kb-pad");
  root.style.removeProperty("--kb-inset");
  const dock = root.querySelector<HTMLElement>("[data-kb-dock]");
  dock?.style.removeProperty("top");
  root.querySelectorAll<HTMLElement>(".create-piece").forEach((card) => {
    card.style.removeProperty("transform");
  });
}

function phoneChrome(): boolean {
  return document.documentElement.dataset.chrome === "phone";
}

/** Keep the piece card, including Done, one sheet above the keyboard. */
function placePieceCard(card: HTMLElement, vv: VisualViewport) {
  const phone = phoneChrome();
  const shift = new DOMMatrixReadOnly(getComputedStyle(card).transform).m42 || 0;
  const rect = card.getBoundingClientRect();
  const dock = phone ? card.querySelector<HTMLElement>("[data-kb-dock]") : null;
  const anchor = dock ? dock.getBoundingClientRect().bottom : rect.bottom;
  const naturalAnchor = anchor - shift;
  const naturalTop = rect.top - shift;
  const target = visibleBottom(vv) - (phone ? PIECE_ACCESSORY : 0);
  const lift = Math.max(0, Math.round(naturalAnchor - target));
  const maxLift = Math.max(0, Math.round(naturalTop - 64));
  const applied = Math.min(lift, maxLift);
  if (applied > 0) card.style.transform = `translateY(${-applied}px)`;
  else card.style.removeProperty("transform");
}

/** Visible bottom in the same coordinate space as getBoundingClientRect. */
function visibleBottom(vv: VisualViewport): number {
  const shell = document.querySelector<HTMLElement>(".native-screen");
  const cssTop = shell ? Number.parseFloat(getComputedStyle(shell).top) : Number.NaN;
  return visibleBottomY(
    vv.height,
    vv.offsetTop,
    shell ? shell.getBoundingClientRect().top : null,
    Number.isFinite(cssTop) ? cssTop : null,
  );
}

function scrollField(field: HTMLElement, scroller: HTMLElement, limit: number) {
  const rect = field.getBoundingClientRect();
  const top = scroller.getBoundingClientRect().top;
  if (rect.bottom > limit) scroller.scrollTop += rect.bottom - limit;
  else if (rect.top < top + CLEARANCE) scroller.scrollTop -= top + CLEARANCE - rect.top;
}

/**
 * While a Create field is focused and the keyboard is up, the step primary
 * sits on the visual viewport. The piece card stays one sheet (Done included)
 * so iOS cannot clip the name or drop Done into the photo. On phone, Done also
 * clears the accessory bar, and Title or Caption keeps 120px above the
 * visual bottom.
 */
export function useKeyboardDock() {
  useEffect(() => {
    const vv = window.visualViewport;
    let timer = 0;
    let pieceTimer = 0;
    let pieceFrame = 0;
    let animationTimer = 0;

    function sync() {
      const vv = window.visualViewport;
      const field = document.activeElement;
      const root =
        vv && field instanceof HTMLElement && field.matches(FIELD)
          ? field.closest<HTMLElement>("[data-kb-root]")
          : null;
      document.querySelectorAll<HTMLElement>("[data-kb-root][data-kb]").forEach((el) => {
        if (el !== root) release(el);
      });
      if (!vv || !root || !(field instanceof HTMLElement)) return;
      const piece = field.closest<HTMLElement>(".create-piece");
      if (piece && field.matches(TOP_PIECE_FIELD)) piece.scrollTop = 0;
      const covered = window.innerHeight - vv.height;
      const insetNow = keyboardInset(window.innerHeight, vv.height, vv.offsetTop);
      // iOS can scroll offsetTop by about the keyboard height, which makes
      // keyboardInset() ~ 0 while the visual viewport is still short.
      if (insetNow < MIN_KEYBOARD && covered < MIN_KEYBOARD) {
        release(root);
        return;
      }
      if (piece) {
        root.dataset.kb = "open";
        root.style.setProperty("--kb-inset", "0px");
        root.style.setProperty("--kb-pad", "0px");
        piece.querySelector<HTMLElement>("[data-kb-dock]")?.style.removeProperty("top");
        placePieceCard(piece, vv);
        return;
      }
      const bottom = visibleBottom(vv);
      const dock = root.querySelector<HTMLElement>("[data-kb-dock]");
      const scroller = scrollParent(field);
      const phoneDetails = phoneChrome() && Boolean(field.closest(".create-details"));
      root.dataset.kb = "open";
      root.style.setProperty("--kb-inset", `${Math.max(0, root.getBoundingClientRect().bottom - bottom)}px`);
      let dockHeight = 0;
      if (dock) {
        const screenTop = dock.closest(".native-screen")?.getBoundingClientRect().top ?? 0;
        dock.style.top = `${bottom - screenTop}px`;
        dockHeight = dock.offsetHeight;
      }
      const hidden = scroller ? Math.max(0, scroller.getBoundingClientRect().bottom - bottom) : 0;
      if (phoneDetails) {
        const inset = Math.max(keyboardInset(window.innerHeight, vv.height, vv.offsetTop), hidden);
        root.style.setProperty("--kb-pad", `${Math.ceil(inset + DETAILS_CLEARANCE)}px`);
      } else {
        root.style.setProperty("--kb-pad", `${Math.ceil(dockHeight + hidden + CLEARANCE)}px`);
      }
      if (!scroller) return;
      const limit = phoneDetails ? bottom - DETAILS_CLEARANCE : bottom - dockHeight - CLEARANCE;
      scrollField(field, scroller, limit);
      if (phoneDetails && field.getBoundingClientRect().bottom > limit + 1) {
        root.dataset.kbPhoto = "collapse";
        scrollField(field, scroller, limit);
      }
    }

    function later() {
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, 30);
    }

    function resync() {
      sync();
      window.clearTimeout(animationTimer);
      animationTimer = window.setTimeout(sync, RESYNC_MS);
    }

    function focused() {
      resync();
      later();
      const field = document.activeElement;
      if (!(field instanceof HTMLElement) || !field.closest(".create-piece")) return;
      window.cancelAnimationFrame(pieceFrame);
      let frames = 0;
      const pump = () => {
        sync();
        if (++frames < 8) pieceFrame = window.requestAnimationFrame(pump);
      };
      pieceFrame = window.requestAnimationFrame(pump);
      window.clearTimeout(pieceTimer);
      pieceTimer = window.setTimeout(sync, 450);
    }

    document.addEventListener("focusin", focused);
    document.addEventListener("focusout", later);
    vv?.addEventListener("resize", resync);
    vv?.addEventListener("scroll", resync);
    window.addEventListener("resize", sync);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(pieceTimer);
      window.clearTimeout(animationTimer);
      window.cancelAnimationFrame(pieceFrame);
      document.removeEventListener("focusin", focused);
      document.removeEventListener("focusout", later);
      vv?.removeEventListener("resize", resync);
      vv?.removeEventListener("scroll", resync);
      window.removeEventListener("resize", sync);
      document.querySelectorAll<HTMLElement>("[data-kb-root][data-kb]").forEach(release);
    };
  }, []);
}
