import { useEffect } from "react";
import { keyboardInset, visibleBottomY } from "@/lib/pwa/viewport";

const FIELD = "input, textarea";
const CLEARANCE = 16;
const MIN_KEYBOARD = 80;
const TOP_PIECE_FIELD = ".create-piece-name, .create-piece-retailer";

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
  root.style.removeProperty("--kb-pad");
  root.style.removeProperty("--kb-inset");
  const dock = root.querySelector<HTMLElement>("[data-kb-dock]");
  dock?.style.removeProperty("top");
  root.querySelectorAll<HTMLElement>(".create-piece").forEach((card) => {
    card.style.removeProperty("transform");
  });
}

/** Keep the piece card, including Done, on the visible bottom as one sheet. */
function placePieceCard(card: HTMLElement, vv: VisualViewport) {
  const shift = new DOMMatrixReadOnly(getComputedStyle(card).transform).m42 || 0;
  const rect = card.getBoundingClientRect();
  const naturalBottom = rect.bottom - shift;
  const naturalTop = rect.top - shift;
  const lift = Math.max(0, Math.round(naturalBottom - visibleBottom(vv)));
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

/**
 * While a Create field is focused and the keyboard is up, the step primary
 * sits on the visual viewport. The piece card stays one sheet (Done included)
 * so iOS cannot clip the name or drop Done into the photo.
 */
export function useKeyboardDock() {
  useEffect(() => {
    const vv = window.visualViewport;
    let timer = 0;
    let pieceTimer = 0;
    let pieceFrame = 0;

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
      if (keyboardInset(window.innerHeight, vv.height, vv.offsetTop) < MIN_KEYBOARD) {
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
      root.dataset.kb = "open";
      root.style.setProperty("--kb-inset", `${Math.max(0, root.getBoundingClientRect().bottom - bottom)}px`);
      let dockHeight = 0;
      if (dock) {
        const screenTop = dock.closest(".native-screen")?.getBoundingClientRect().top ?? 0;
        dock.style.top = `${bottom - screenTop}px`;
        dockHeight = dock.offsetHeight;
      }
      const hidden = scroller ? Math.max(0, scroller.getBoundingClientRect().bottom - bottom) : 0;
      root.style.setProperty("--kb-pad", `${Math.ceil(dockHeight + hidden + CLEARANCE)}px`);
      if (!scroller) return;
      const rect = field.getBoundingClientRect();
      const limit = bottom - dockHeight - CLEARANCE;
      if (rect.bottom > limit) {
        scroller.scrollTop += rect.bottom - limit;
      } else if (rect.top < scroller.getBoundingClientRect().top + CLEARANCE) {
        scroller.scrollTop -= scroller.getBoundingClientRect().top + CLEARANCE - rect.top;
      }
    }

    function later() {
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, 30);
    }

    function focused() {
      sync();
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
    vv?.addEventListener("resize", sync);
    vv?.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(pieceTimer);
      window.cancelAnimationFrame(pieceFrame);
      document.removeEventListener("focusin", focused);
      document.removeEventListener("focusout", later);
      vv?.removeEventListener("resize", sync);
      vv?.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
      document.querySelectorAll<HTMLElement>("[data-kb-root][data-kb]").forEach(release);
    };
  }, []);
}