/** Phone look dock calls the plate's Shop opener without rendering a second sheet. */

let openShop: (() => void) | null = null;
let focusDockShop = false;

export function bindLookShop(fn: () => void): () => void {
  openShop = fn;
  return () => {
    if (openShop === fn) openShop = null;
  };
}

export function triggerLookShop(): void {
  focusDockShop = true;
  openShop?.();
}

/** The dock Shop unmounts while the sheet is open. Focus it again when it returns. */
export function consumeDockShopFocus(): boolean {
  const pending = focusDockShop;
  if (pending) {
    setTimeout(() => {
      focusDockShop = false;
    }, 0);
  }
  return pending;
}