import { act, createElement, type ReactNode } from "react";

function mockView({ children }: { children?: ReactNode }) {
  return createElement("div", null, children);
}

jest.mock("expo-router", () => {
  // jest.mock is hoisted above imports, so React has to be required here.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement } = require("react") as typeof import("react");
  function Screen({
    options,
  }: {
    options?: {
      title?: string;
      tabBarIcon?: (props: { color: string }) => import("react").ReactNode;
      tabBarLabel?: unknown;
      tabBarAccessibilityLabel?: string;
      tabBarButton?: unknown;
    };
  }) {
    const label = options?.tabBarLabel;
    const hidesLabel = typeof label === "function" && (label as () => unknown)() === null;
    return createElement(
      "div",
      {
        "data-tab": options?.title,
        "data-hides-label": String(hidesLabel),
        "data-a11y": options?.tabBarAccessibilityLabel ?? "",
        "data-custom-button": String(typeof options?.tabBarButton === "function"),
      },
      options?.title,
      options?.tabBarIcon?.({ color: "#111111" }),
    );
  }
  function TabBar({ children }: { children?: import("react").ReactNode }) {
    return createElement("nav", null, children);
  }
  return { Tabs: Object.assign(TabBar, { Screen }) };
});
jest.mock("expo-symbols", () => ({
  SymbolView: () => null,
}));
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(async () => undefined),
  impactAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: { Light: "light" },
}));
jest.mock("react-native", () => ({
  View: mockView,
  StyleSheet: { create: (styles: unknown) => styles },
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock("@/src/theme", () => ({
  theme: {
    foreground: "#111111",
    meta: "#666666",
    card: "#FFFFFF",
    hairline: "#E5E5E5",
    fontSansMedium: "Figtree_500Medium",
  },
}), { virtual: true });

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
const TabLayout = jest.requireActual<typeof import("../app/(tabs)/_layout")>("../app/(tabs)/_layout").default;

describe("tab bar", () => {
  it("orders Home, Houses, Create, and You", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => {
      root.render(createElement(TabLayout));
    });
    const titles = [...container.querySelectorAll("[data-tab]")].map((node) => node.getAttribute("data-tab"));
    expect(titles).toEqual(["Home", "Houses", "Create", "You"]);
    // The 44x44 Create square owns its whole slot: no label under it, so nothing collides.
    const create = container.querySelector('[data-tab="Create"]');
    expect(create?.getAttribute("data-hides-label")).toBe("true");
    expect(create?.getAttribute("data-a11y")).toBe("Create");
    expect(create?.getAttribute("data-custom-button")).toBe("true");
    const home = container.querySelector('[data-tab="Home"]');
    expect(home?.getAttribute("data-hides-label")).toBe("false");
    await act(async () => root.unmount());
  });
});
