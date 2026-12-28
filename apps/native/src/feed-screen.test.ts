import { act, createElement, type ReactNode } from "react";

const mockRouter = { push: jest.fn() };
const mockApi = { listLooks: jest.fn() };

function mockControl(tag: string) {
  function MockControl({
    children,
    onPress,
    accessibilityLabel,
  }: {
    children?: ReactNode;
    onPress?: () => void;
    accessibilityLabel?: string;
  }) {
    return createElement(tag, { "data-label": accessibilityLabel, onClick: onPress }, children);
  }
  MockControl.displayName = tag;
  return MockControl;
}

function mockFlatList<T>({
  data,
  renderItem,
}: {
  data: T[];
  renderItem: (info: { item: T }) => ReactNode;
}) {
  return createElement(
    "div",
    null,
    data.map((item, index) => createElement("div", { key: index }, renderItem({ item }))),
  );
}

jest.mock("react-native", () => ({
  FlatList: mockFlatList,
  Pressable: mockControl("button"),
  RefreshControl: () => null,
  Text: mockControl("span"),
  View: mockControl("div"),
  StyleSheet: { create: (styles: unknown) => styles },
  useWindowDimensions: () => ({ width: 390, height: 844 }),
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: mockControl("div"),
}));

jest.mock("expo-router", () => ({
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
jest.mock("@/src/api", () => ({ api: mockApi }), { virtual: true });
jest.mock("@/src/config", () => ({ API_URL: "https://thelooktag.com" }), { virtual: true });
jest.mock("@/src/theme", () => ({ theme: { fontSans: "sans", fontSansMedium: "sans", fontDisplay: "display", foreground: "#111", background: "#F4F4F4", muted: "#eee", mutedForeground: "#666", meta: "#666" } }), { virtual: true });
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
const FeedScreen = jest.requireActual<typeof import("../app/(tabs)/index")>("../app/(tabs)/index").default;

describe("Home feed", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    jest.clearAllMocks();
    mockApi.listLooks.mockResolvedValue([
      {
        id: "look-1",
        title: "Sunday Coat",
        creator: "Amara",
        creatorHandle: "amara",
        imageSrc: "/looks/coat.webp",
        gallery: [{ id: "s2", imageSrc: "/looks/back.webp" }],
      },
      {
        id: "look-2",
        title: "One Photo",
        creator: "Jonas",
        imageSrc: "/looks/one.webp",
      },
    ]);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("renders a quiet slide badge, a wrapping title, and the @handle", async () => {
    await act(async () => {
      root.render(createElement(FeedScreen));
    });
    for (let i = 0; i < 6; i += 1) {
      await act(async () => {
        await Promise.resolve();
      });
    }
    expect(container.textContent).toContain("LOOKTAG");
    expect(container.textContent).toContain("Sunday Coat");
    expect(container.textContent).toContain("@amara");
    expect(container.textContent).toContain("1/2");
    expect(container.textContent).toContain("One Photo");
    expect(container.textContent).toContain("@Jonas");
    expect(container.textContent).not.toContain("1/1");
    expect(container.textContent).not.toMatch(/follower|cheapest|€/i);
  });
});
