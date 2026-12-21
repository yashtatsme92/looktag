/** First-paint Houses chrome, mirrored on `<html data-houses>`. */

export function readHousesFromDocument(): boolean | undefined {
  if (typeof document === "undefined") return undefined;
  const value = document.documentElement.getAttribute("data-houses");
  if (value === "off") return false;
  if (value === "on") return true;
  return undefined;
}

export function housesDataAttr(labelsEnabled: boolean | undefined): "on" | "off" | undefined {
  if (labelsEnabled === false) return "off";
  if (labelsEnabled === true) return "on";
  return undefined;
}

export function syncHousesAttribute(labelsEnabled: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-houses", labelsEnabled ? "on" : "off");
}
