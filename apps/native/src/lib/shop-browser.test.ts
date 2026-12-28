jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(),
  WebBrowserPresentationStyle: { PAGE_SHEET: "pageSheet" },
}));

const { openShopBrowser } = jest.requireActual("./shop-browser") as typeof import("./shop-browser");
const mockWebBrowser = jest.requireMock("expo-web-browser") as { openBrowserAsync: jest.Mock };

describe("shop browser", () => {
  beforeEach(() => {
    mockWebBrowser.openBrowserAsync.mockClear();
  });

  it("opens the retailer in a page sheet instead of a pushed webview", async () => {
    await openShopBrowser("https://www.zalando.de/coat");
    expect(mockWebBrowser.openBrowserAsync).toHaveBeenCalledWith("https://www.zalando.de/coat", {
      presentationStyle: "pageSheet",
      dismissButtonStyle: "close",
      controlsColor: "#111111",
      toolbarColor: "#FFFFFF",
    });
  });
});
