import { act, createElement, useEffect, type ReactNode } from "react";

const mockParams = { id: "house-a" };
const mockApi = {
  getHouse: jest.fn(),
  listFollows: jest.fn(),
  followHouse: jest.fn(),
  unfollowHouse: jest.fn(),
};
const mockUseEffect = useEffect;

function mockNative(tag: string) {
  function MockNative({ children, onPress }: { children?: ReactNode; onPress?: () => void }) {
    return createElement(tag, { onClick: onPress }, children);
  }
  MockNative.displayName = tag;
  return MockNative;
}

function mockLoadingState({ label }: { label: string }) {
  return createElement("span", null, label);
}
mockLoadingState.displayName = "LoadingState";

function mockErrorState({ message }: { message: string }) {
  return createElement("span", null, message);
}
mockErrorState.displayName = "ErrorState";

function mockEmptyState({ title }: { title: string }) {
  return createElement("span", null, title);
}
mockEmptyState.displayName = "EmptyState";

jest.mock("react-native", () => ({
  Image: mockNative("div"),
  Pressable: mockNative("button"),
  ScrollView: mockNative("div"),
  Text: mockNative("span"),
  View: mockNative("div"),
  StyleSheet: { create: (styles: unknown) => styles },
}));

jest.mock("@/src/components/editorial-bar", () => ({ EditorialBar: () => null }), { virtual: true });
jest.mock("expo-image", () => ({ Image: mockNative("div") }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: mockNative("div") }));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (callback: () => void) => mockUseEffect(callback, [callback]),
}));

jest.mock("@/src/api", () => ({ api: mockApi }), { virtual: true });
jest.mock("@/src/auth/session", () => ({ useSession: () => ({ ready: true, signedIn: true }) }), { virtual: true });
jest.mock("@/src/config", () => ({ API_URL: "https://example.test" }), { virtual: true });
jest.mock(
  "@/src/components/states",
  () => ({
    LoadingState: mockLoadingState,
    ErrorState: mockErrorState,
    EmptyState: mockEmptyState,
  }),
  { virtual: true },
);
jest.mock("@/src/lib/media", () => ({ feedImageUrl: () => "", absoluteMediaUrl: () => "" }), { virtual: true });
jest.mock("@/src/theme", () => ({ theme: {} }), { virtual: true });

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
const HouseDetailScreen = jest.requireActual<typeof import("../app/house/[id]")>("../app/house/[id]").default;

function house(id: string) {
  return {
    label: { id, name: id, city: "", bio: "", scouted: false },
    styles: [],
    collection: [],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("House detail", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    mockParams.id = "house-a";
    jest.clearAllMocks();
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
  });

  it("keeps the House visible when loading follows fails", async () => {
    mockApi.getHouse.mockResolvedValue(house("house-a"));
    mockApi.listFollows.mockRejectedValue(new Error("Follow lookup failed"));

    await act(async () => root.render(createElement(HouseDetailScreen)));

    expect(container.textContent).toContain("house-a");
    expect(container.textContent).toContain("Follow");
    expect(container.textContent).not.toContain("Follow lookup failed");
  });

  it("resets the screen on ID changes and ignores late responses from the previous House", async () => {
    const firstFollows = deferred<{ houses: { labelId: string }[] }>();
    const secondHouse = deferred<ReturnType<typeof house>>();
    mockApi.getHouse.mockResolvedValueOnce(house("house-a")).mockReturnValueOnce(secondHouse.promise);
    mockApi.listFollows.mockReturnValueOnce(firstFollows.promise).mockResolvedValueOnce({ houses: [] });

    await act(async () => root.render(createElement(HouseDetailScreen)));
    expect(container.textContent).toContain("house-a");

    mockParams.id = "house-b";
    await act(async () => root.render(createElement(HouseDetailScreen)));
    expect(container.textContent).toContain("Loading House");
    expect(container.textContent).not.toContain("house-a");

    await act(async () => secondHouse.resolve(house("house-b")));
    await act(async () => firstFollows.resolve({ houses: [{ labelId: "house-a" }] }));
    expect(container.textContent).toContain("house-b");
    expect(container.textContent).not.toContain("house-a");
    expect(container.textContent).not.toContain("Following");
  });

  it("does not display an old House when its request finishes after navigation", async () => {
    const firstHouse = deferred<ReturnType<typeof house>>();
    mockApi.getHouse.mockReturnValueOnce(firstHouse.promise).mockResolvedValueOnce(house("house-b"));
    mockApi.listFollows.mockResolvedValue({ houses: [] });

    await act(async () => root.render(createElement(HouseDetailScreen)));
    mockParams.id = "house-b";
    await act(async () => root.render(createElement(HouseDetailScreen)));
    await act(async () => firstHouse.resolve(house("house-a")));

    expect(container.textContent).toContain("house-b");
    expect(container.textContent).not.toContain("house-a");
    expect(mockApi.listFollows).toHaveBeenCalledTimes(1);
  });
});
