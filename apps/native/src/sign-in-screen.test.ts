import { act, createElement, type ReactNode } from "react";

const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => false) };
const mockSession = { signIn: jest.fn() };

type ControlNode = HTMLElement & { press?: () => void };

function mockControl(tag: string) {
  function MockControl({
    children,
    onPress,
    accessibilityLabel,
    accessibilityRole,
  }: {
    children?: ReactNode;
    onPress?: () => void;
    accessibilityLabel?: string;
    accessibilityRole?: string;
  }) {
    return createElement(
      tag,
      {
        ref: (node: ControlNode | null) => {
          if (!node) return;
          node.press = () => onPress?.();
        },
        "data-label": accessibilityLabel,
        "data-role": accessibilityRole,
      },
      children,
    );
  }
  MockControl.displayName = tag;
  return MockControl;
}

jest.mock("react-native", () => ({
  KeyboardAvoidingView: mockControl("div"),
  Platform: { OS: "ios" },
  Pressable: mockControl("button"),
  ScrollView: mockControl("div"),
  Text: mockControl("span"),
  TextInput: mockControl("span"),
  View: mockControl("div"),
  StyleSheet: { create: (styles: unknown) => styles },
}));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: mockControl("div") }));
jest.mock("expo-symbols", () => ({ SymbolView: () => null }));
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@/src/auth/session", () => ({ useSession: () => mockSession }), { virtual: true });
jest.mock("@/src/theme", () => ({ theme: {} }), { virtual: true });
jest.mock("@/src/components/editorial-bar", () => jest.requireActual("./components/editorial-bar"), { virtual: true });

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
const SignInScreen = jest.requireActual<typeof import("../app/sign-in")>("../app/sign-in").default;

describe("Sign in chrome", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    jest.clearAllMocks();
    container = document.createElement("div");
    root = createRoot(container);
    await act(async () => root.render(createElement(SignInScreen)));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
  });

  it("renders its own Playfair header with a Close control", () => {
    expect(container.querySelector('[data-role="header"]')?.textContent).toBe("Sign in");
    expect(container.querySelector('[data-label="Close"]')).not.toBeNull();
  });

  it("closes back when there is history and goes home when opened directly", async () => {
    const close = container.querySelector('[data-label="Close"]') as ControlNode;
    await act(async () => close.press?.());
    expect(mockRouter.replace).toHaveBeenCalledWith("/");
    mockRouter.canGoBack.mockReturnValue(true);
    await act(async () => close.press?.());
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
});
