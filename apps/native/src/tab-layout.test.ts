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
    options?: { title?: string; tabBarIcon?: (props: { color: string }) => import("react").ReactNode };
  }) {
    return createElement(
      "div",
      { "data-tab": options?.title },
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
    await act(async () => root.unmount());
  });
});
