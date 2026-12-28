import { act, createElement, type ReactNode } from "react";

const mockSession = {
  ready: true,
  signedIn: true,
  needsUsername: false,
  email: "owner@looktag.test",
  username: "owner",
};
const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockApi = {
  createLook: jest.fn(),
  uploadLookImage: jest.fn(),
};
const mockPicker = {
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
};
const mockManipulator = {
  manipulateAsync: jest.fn(),
  SaveFormat: { JPEG: "jpeg" },
};

type ControlNode = HTMLElement & {
  press?: () => void;
  change?: (value: string) => void;
};

function mockControl(tag: string) {
  function MockControl({
    children,
    onPress,
    onChangeText,
    accessibilityLabel,
    value,
  }: {
    children?: ReactNode;
    onPress?: () => void;
    onChangeText?: (next: string) => void;
    accessibilityLabel?: string;
    value?: string;
  }) {
    return createElement(
      tag,
      {
        ref: (node: ControlNode | null) => {
          if (!node) return;
          node.press = () => onPress?.();
          node.change = (next: string) => onChangeText?.(next);
        },
        "data-label": accessibilityLabel,
      },
      value ?? children,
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
  Image: mockControl("div"),
  KeyboardAvoidingView: mockControl("div"),
  Platform: { OS: "ios" },
  Pressable: mockControl("button"),
  ScrollView: mockControl("div"),
  Text: mockControl("span"),
  TextInput: mockControl("span"),
  View: mockControl("div"),
  StyleSheet: { create: (styles: unknown) => styles },
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: mockControl("div"),
}));

jest.mock("@/src/components/editorial-bar", () => ({ EditorialBar: () => null }), { virtual: true });
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
}));

jest.mock("expo-image-picker", () => mockPicker);
jest.mock("expo-image-manipulator", () => mockManipulator);
jest.mock("@/src/api", () => ({ api: mockApi }), { virtual: true });
jest.mock("@/src/auth/session", () => ({ useSession: () => mockSession }), { virtual: true });
jest.mock(
  "@/src/components/states",
  () => ({
    LoadingState: mockLoadingState,
    ErrorState: mockErrorState,
    EmptyState: () => null,
  }),
  { virtual: true },
);
jest.mock("@/src/theme", () => ({ theme: {} }), { virtual: true });
jest.mock("@/src/lib/create-look", () => jest.requireActual("./lib/create-look"), { virtual: true });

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
const CreateScreen = jest.requireActual<typeof import("../app/(tabs)/create")>("../app/(tabs)/create").default;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function pressButton(container: HTMLElement, label: string) {
  const match = [...container.querySelectorAll("button")].find((node) => node.textContent === label) as
    | ControlNode
    | undefined;
  if (!match?.press) throw new Error(`Missing button ${label}`);
  match.press();
}

function field(container: HTMLElement, label: string) {
  const match = container.querySelector(`[data-label="${label}"]`) as ControlNode | null;
  if (!match?.change) throw new Error(`Missing field ${label}`);
  return match;
}

function allowPhoto() {
  mockPicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true });
  mockPicker.launchImageLibraryAsync.mockResolvedValue({
    canceled: false,
    assets: [{ uri: "file://coat.jpg", width: 800, height: 1000 }],
  });
  mockManipulator.manipulateAsync.mockResolvedValue({ width: 800, height: 1000, base64: "abcd" });
}

describe("Create screen", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    mockSession.ready = true;
    mockSession.signedIn = true;
    mockSession.needsUsername = false;
    jest.clearAllMocks();
    mockApi.createLook.mockResolvedValue({ id: "look-1" });
    mockApi.uploadLookImage.mockResolvedValue({ id: "look-1" });
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
  });

  async function renderScreen() {
    await act(async () => root.render(createElement(CreateScreen)));
  }

  async function fillLook(title: string) {
    allowPhoto();
    await act(async () => pressButton(container, "Choose photo"));
    await act(async () => field(container, "Title").change?.(title));
  }

  it("clears the draft after a successful publish so the next look is a new one", async () => {
    mockApi.createLook.mockResolvedValueOnce({ id: "look-1" }).mockResolvedValueOnce({ id: "look-2" });
    await renderScreen();
    await fillLook("Wool coat");
    await act(async () => pressButton(container, "Publish"));

    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/look/[id]", params: { id: "look-1" } });
    expect(container.textContent).toContain("Choose photo");
    expect(container.textContent).not.toContain("Wool coat");
    expect(field(container, "Title").textContent).toBe("");

    await fillLook("Second coat");
    await act(async () => pressButton(container, "Publish"));

    expect(mockApi.createLook).toHaveBeenCalledTimes(2);
    expect(mockApi.createLook.mock.calls[1][0].title).toBe("Second coat");
    expect(mockApi.uploadLookImage).toHaveBeenLastCalledWith("look-2", expect.objectContaining({ imageSrc: expect.any(String) }));
  });

  it("drops the draft and asks for sign-in again after sign-out", async () => {
    await renderScreen();
    expect(mockRouter.push).not.toHaveBeenCalled();
    await fillLook("Wool coat");

    mockSession.signedIn = false;
    await renderScreen();
    expect(container.textContent).toContain("Sign in to publish a look.");
    expect(mockRouter.push).toHaveBeenCalledWith("/sign-in");
    const prompts = mockRouter.push.mock.calls.filter((call) => call[0] === "/sign-in").length;

    mockSession.signedIn = true;
    await renderScreen();
    expect(container.textContent).toContain("Choose photo");
    expect(container.textContent).not.toContain("Wool coat");

    mockSession.signedIn = false;
    await renderScreen();
    const promptsAfter = mockRouter.push.mock.calls.filter((call) => call[0] === "/sign-in").length;
    expect(promptsAfter).toBe(prompts + 1);
  });

  it("shows a photo error when the library cannot load the file", async () => {
    await renderScreen();
    mockPicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true });
    mockPicker.launchImageLibraryAsync.mockRejectedValue(new Error("That photo is still downloading."));
    await act(async () => pressButton(container, "Choose photo"));
    expect(container.textContent).toContain("That photo is still downloading.");
    expect(container.textContent).toContain("Choose photo");

    mockPicker.launchImageLibraryAsync.mockRejectedValue("offline");
    await act(async () => pressButton(container, "Choose photo"));
    expect(container.textContent).toContain("Could not load that photo.");
  });

  it("ignores a second publish tap while the first is still sending", async () => {
    const pending = deferred<{ id: string }>();
    mockApi.createLook.mockReturnValue(pending.promise);
    await renderScreen();
    await fillLook("Wool coat");
    await act(async () => pressButton(container, "Publish"));
    expect(container.textContent).toContain("Publishing...");
    await act(async () => pressButton(container, "Publishing..."));
    expect(mockApi.createLook).toHaveBeenCalledTimes(1);
    await act(async () => pending.resolve({ id: "look-1" }));
    expect(mockApi.uploadLookImage).toHaveBeenCalledTimes(1);
  });
});
