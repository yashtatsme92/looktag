import { act, createElement, type ReactNode } from "react";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
const mockSession = { ready: true, signedIn: true, needsUsername: false };
const mockOpenShopBrowser = jest.fn();
const mockApi = {
  getLook: jest.fn(),
  listSaves: jest.fn(),
  saveLook: jest.fn(),
  unsaveLook: jest.fn(),
  getEcho: jest.fn(),
};

type ControlNode = HTMLElement & { press?: () => void };

function fillOf(style: unknown): string {
  const flat = (value: unknown): Record<string, unknown>[] =>
    Array.isArray(value) ? value.flatMap(flat) : value && typeof value === "object" ? [value as Record<string, unknown>] : [];
  const fill = flat(style).reduce<unknown>((current, row) => row.backgroundColor ?? current, "");
  return String(fill);
}

function mockControl(tag: string) {
  function MockControl({
    children,
    onPress,
    accessibilityLabel,
    accessibilityState,
    style,
  }: {
    style?: unknown;
    children?: ReactNode;
    onPress?: () => void;
    accessibilityLabel?: string;
    accessibilityState?: { selected?: boolean };
  }) {
    return createElement(
      tag,
      {
        ref: (node: ControlNode | null) => {
          if (!node) return;
          node.press = () => onPress?.();
        },
        "data-label": accessibilityLabel,
        "data-selected": accessibilityState?.selected ? "true" : "false",
        "data-fill": fillOf(style),
      },
      children,
    );
  }
  MockControl.displayName = tag;
  return MockControl;
}

jest.mock("react-native", () => ({
  Pressable: mockControl("button"),
  ScrollView: mockControl("div"),
  Text: mockControl("span"),
  View: mockControl("div"),
  StyleSheet: { create: (styles: unknown) => styles },
  Share: { share: jest.fn() },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "look-1" }),
  useRouter: () => mockRouter,
  useFocusEffect: (effect: () => void) => {
    // jest.mock is hoisted above imports, so React has to be required here.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require("react") as typeof import("react");
    React.useEffect(() => effect(), [effect]);
  },
}));

jest.mock("expo-image", () => ({ Image: mockControl("img") }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: "light" },
}));
jest.mock("react-native-reanimated", () => ({
  __esModule: true,
  default: { View: mockControl("div") },
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: () => ({}),
  withSequence: (value: unknown) => value,
  withSpring: (value: unknown) => value,
}));
jest.mock("@/src/api", () => ({ api: mockApi }), { virtual: true });
jest.mock("@/src/auth/session", () => ({ useSession: () => mockSession }), { virtual: true });
jest.mock("@/src/config", () => ({ API_URL: "https://thelooktag.com" }), { virtual: true });
jest.mock("@/src/theme", () => ({ theme: { fontSans: "sans", fontSansMedium: "sans", fontDisplay: "display", foreground: "#111", card: "#fff", background: "#F4F4F4", muted: "#eee", mutedForeground: "#666", meta: "#666", hairline: "#E5E5E5", destructive: "#700" } }), { virtual: true });
jest.mock("@/src/lib/shop-browser", () => ({ openShopBrowser: mockOpenShopBrowser }), { virtual: true });
jest.mock(
  "@/src/components/states",
  () => ({
    LoadingState: mockLoadingState,
    ErrorState: mockErrorState,
  }),
  { virtual: true },
);

function mockLoadingState({ label }: { label: string }) {
  return createElement("span", null, label);
}
function mockErrorState({ message }: { message: string }) {
  return createElement("span", null, message);
}

const { JSDOM } = jest.requireActual("jsdom") as {
  JSDOM: new () => { window: Window & typeof globalThis };
};
const dom = new JSDOM();
Object.assign(globalThis, { window: dom.window, document: dom.window.document, navigator: dom.window.navigator });

const { createRoot } = jest.requireActual("react-dom/client") as {
  createRoot: (container: HTMLElement) => {
    render: (node: ReturnType<typeof createElement>) => void;
    unmount: () => void;
  };
};
const LookDetailScreen = jest.requireActual<typeof import("../app/look/[id]")>("../app/look/[id]").default;

function look() {
  return {
    id: "look-1",
    userId: "user-1",
    title: "Sunday Coat",
    caption: "Cold morning",
    creator: "Amara",
    creatorHandle: "amara",
    imageSrc: "/looks/coat.webp",
    createdAt: 1,
    updatedAt: 1,
    tags: [
      {
        id: "pin-1",
        x: 30,
        y: 40,
        name: "Sunday Coat",
        brand: "Atelier",
        price: "€120",
        currency: "EUR",
        url: "https://www.zalando.de/coat",
        retailerId: "zalando",
        offers: [],
      },
      {
        id: "pin-2",
        x: 60,
        y: 70,
        name: "Wide Trouser",
        brand: "Atelier",
        price: "",
        currency: "",
        url: "https://www.zalando.de/trouser",
        retailerId: "zalando",
        offers: [],
      },
    ],
    gallery: [{ id: "slide-2", imageSrc: "/looks/back.webp" }],
  };
}

function labels(container: HTMLElement) {
  return [...container.querySelectorAll("[data-label]")].map((node) => node.getAttribute("data-label"));
}

function press(container: HTMLElement, label: string) {
  const match = [...container.querySelectorAll("[data-label]")].find((node) => node.getAttribute("data-label") === label) as
    | ControlNode
    | undefined;
  if (!match?.press) throw new Error(`Missing control ${label}`);
  match.press();
}

describe("Look detail screen", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    jest.clearAllMocks();
    mockApi.getLook.mockResolvedValue(look());
    mockApi.listSaves.mockResolvedValue({ saves: [] });
    mockApi.saveLook.mockResolvedValue({ ok: true });
    mockApi.getEcho.mockResolvedValue({ source: {}, matches: [], isSparse: false, isEmpty: true, version: "echo-v1" });
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  async function renderLook() {
    await act(async () => {
      root.render(createElement(LookDetailScreen));
    });
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }
  }

  it("keeps the shop button below the title and highlights the matching piece with no extra row", async () => {
    await renderLook();
    const order = labels(container);
    expect(order.indexOf("Look photo")).toBeGreaterThan(-1);
    expect(order.indexOf("Save")).toBeGreaterThan(order.indexOf("Look photo"));
    expect(order.indexOf("Shop Zalando")).toBeGreaterThan(order.indexOf("Save"));
    expect(container.textContent).toContain("Sunday Coat");
    expect(container.textContent).toContain("@amara");
    expect(container.textContent).toContain("2 pieces");
    expect(container.textContent).not.toMatch(/cheapest|€|follower/i);

    await act(async () => press(container, "Pin 2"));
    const piece = container.querySelector('[data-label="Piece 2 Wide Trouser"]');
    const other = container.querySelector('[data-label="Piece 1 Sunday Coat"]');
    expect(piece?.getAttribute("data-selected")).toBe("true");
    expect(other?.getAttribute("data-selected")).toBe("false");
    expect(container.querySelectorAll('[data-label="Shop Zalando"]')).toHaveLength(2);
  });

  it("fills only the selected piece's Shop button and pins Back and Share outside the scroll", async () => {
    await renderLook();
    const fills = () => [...container.querySelectorAll('[data-label="Shop Zalando"]')].map((node) => node.getAttribute("data-fill"));
    expect(fills()).toEqual(["#FFFFFF", "#FFFFFF"]);
    await act(async () => press(container, "Pin 2"));
    expect(fills()).toEqual(["#FFFFFF", "#111111"]);
    await act(async () => press(container, "Pin 1"));
    expect(fills()).toEqual(["#111111", "#FFFFFF"]);
    // The editorial band under the photo is the #1C1B1A surface.
    expect([...container.querySelectorAll("[data-fill]")].some((node) => node.getAttribute("data-fill") === "#1C1B1A")).toBe(true);
    // Back and Share render after the scrolling content, i.e. as a pinned overlay.
    const order = labels(container);
    expect(order.lastIndexOf("Shop Zalando")).toBeLessThan(order.indexOf("Back"));
    expect(order.indexOf("Back")).toBeLessThan(order.indexOf("Share"));
  });

  it("opens the shop in the in-app browser and saves optimistically", async () => {
    let resolveSave: (value: unknown) => void = () => undefined;
    mockApi.saveLook.mockReturnValue(new Promise((resolve) => { resolveSave = resolve; }));
    await renderLook();
    await act(async () => press(container, "Shop Zalando"));
    expect(mockOpenShopBrowser).toHaveBeenCalledWith("https://www.zalando.de/coat");
    await act(async () => press(container, "Save"));
    expect(container.textContent).toContain("Saved");
    await act(async () => {
      resolveSave({ ok: true });
    });
  });
});
