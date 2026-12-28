import * as WebBrowser from "expo-web-browser";

/** In-app shop. Page sheet with the system close control, never a pushed webview. */
export function openShopBrowser(url: string) {
  return WebBrowser.openBrowserAsync(url, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    dismissButtonStyle: "close",
    controlsColor: "#111111",
    toolbarColor: "#FFFFFF",
  });
}
