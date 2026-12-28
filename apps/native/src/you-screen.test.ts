import { act, createElement, useEffect, type ReactNode } from "react";

const mockSession = {
  ready: true,
  signedIn: true,
  needsUsername: false,
  email: "owner@looktag.test",
  username: "owner",
  signOut: jest.fn(),
  deleteAccount: jest.fn(),
};
const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockApi = {
  me: jest.fn(),
  listSaves: jest.fn(),
  listFollows: jest.fn(),
  listLooks: jest.fn(),
  deleteLook: jest.fn(),
};
const mockAlert = jest.fn();
const mockUseEffect = useEffect;

type ControlNode = HTMLElement & { press?: () => void };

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
    return createElement(
      tag,
      {
        ref: (node: ControlNode | null) => {
          if (!node) return;
          node.press = () => onPress?.();
        },
        "data-label": accessibilityLabel,
      },
      children,
    );
  }
  MockControl.displayName = tag;
  return MockControl;
}

function mockLoadingState({ label }: { label: string }) {
  return createElement("span", null, label);
}
mockLoadingState.displayName = "LoadingState";

function mockErrorState({ message }: { message: string }) {
  return createElement("span", null, message);
}
mockErrorState.displayName = "ErrorState";

jest.mock("react-native", () => ({
  Alert: { alert: (...args: unknown[]) => mockAlert(...args) },
  Image: mockControl("div"),
  Pressable: mockControl("button"),
  ScrollView: mockControl("div"),
  Text: mockControl("span"),
  View: mockControl("div"),
  StyleSheet: { create: (styles: unknown) => styles },
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: mockControl("div"),
}));

jest.mock("@/src/components/editorial-bar", () => ({ EditorialBar: () => null }), { virtual: true });
jest.mock("expo-image", () => ({ Image: mockControl("div") }));
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (callback: () => void) => mockUseEffect(callback, [callback]),
}));

jest.mock("@/src/api", () => ({ api: mockApi }), { virtual: true });
jest.mock("@/src/auth/session", () => ({ useSession: () => mockSession }), { virtual: true });
jest.mock("@/src/config", () => ({ API_URL: "https://example.test" }), { virtual: true });
jest.mock(
  "@/src/components/states",
  () => ({
    LoadingState: mockLoadingState,
    ErrorState: mockErrorState,
  }),
  { virtual: true },
);
jest.mock("@/src/lib/saved-look", () => ({ savedLookEntries: () => [], savedLookTitle: (title: string) => title }), {
  virtual: true,
});
jest.mock("@/src/lib/media", () => ({ feedImageUrl: () => "" }), { virtual: true });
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
const YouScreen = jest.requireActual<typeof import("../app/(tabs)/you")>("../app/(tabs)/you").default;

function pressButton(container: HTMLElement, label: string) {
  const match = [...container.querySelectorAll("button")].find(
    (node) => node.textContent === label || node.getAttribute("data-label") === label,
  ) as ControlNode | undefined;
  if (!match?.press) throw new Error(`Missing button ${label}`);
  match.press();
}

function alertButtons(callIndex: number) {
  const buttons = mockAlert.mock.calls[callIndex]?.[2] as { text: string; onPress?: () => void }[];
  return buttons ?? [];
}

describe("You screen account deletion", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    mockSession.ready = true;
    mockSession.signedIn = true;
    jest.clearAllMocks();
    mockApi.me.mockResolvedValue({ user: { id: "u1", email: "owner@looktag.test", emailVerified: true } });
    mockApi.listSaves.mockResolvedValue({ saves: [] });
    mockApi.listFollows.mockResolvedValue({ creators: [], houses: [] });
    mockApi.listLooks.mockResolvedValue([]);
    mockSession.deleteAccount.mockResolvedValue(undefined);
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
  });

  async function renderScreen() {
    await act(async () => root.render(createElement(YouScreen)));
  }

  it("asks twice before deleting and then clears the signed-in state", async () => {
    await renderScreen();
    expect(container.textContent).toContain("Delete account");

    await act(async () => pressButton(container, "Delete account"));
    expect(mockAlert).toHaveBeenCalledTimes(1);
    expect(mockAlert.mock.calls[0]?.[0]).toBe("Delete account?");
    expect(String(mockAlert.mock.calls[0]?.[1])).toMatch(/permanently deletes/i);
    expect(mockSession.deleteAccount).not.toHaveBeenCalled();

    const firstContinue = alertButtons(0).find((button) => button.text === "Continue");
    await act(async () => firstContinue?.onPress?.());
    expect(mockAlert).toHaveBeenCalledTimes(2);
    expect(mockAlert.mock.calls[1]?.[0]).toBe("Delete forever?");
    expect(mockSession.deleteAccount).not.toHaveBeenCalled();

    const confirm = alertButtons(1).find((button) => button.text === "Delete account");
    await act(async () => confirm?.onPress?.());
    expect(mockSession.deleteAccount).toHaveBeenCalledTimes(1);
  });

  it("keeps the account signed in when deletion fails", async () => {
    mockSession.deleteAccount.mockRejectedValue(new Error("Could not reach Looktag."));
    await renderScreen();
    await act(async () => pressButton(container, "Delete account"));
    await act(async () => alertButtons(0).find((button) => button.text === "Continue")?.onPress?.());
    await act(async () => alertButtons(1).find((button) => button.text === "Delete account")?.onPress?.());
    expect(container.textContent).toContain("Could not reach Looktag.");
    expect(container.textContent).toContain("Delete account");
  });
});
