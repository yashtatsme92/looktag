/**
 * Guest-reachable surfaces the suite visits. Paths are seed content, so they
 * exist on a fresh local build (PGlite seed) and on the live site.
 */
import type { RuleId, ViewportKey } from "./design-rules.ts";

export type SurfaceKey =
  | "home"
  | "echo"
  | "look"
  | "creator"
  | "creator-missing"
  | "create"
  | "you"
  | "privacy"
  | "terms"
  | "about"
  | "not-found"
  | "rank"
  | "houses-off"
  | "house-off"
  | "signin-sheet"
  | "feedback-sheet"
  | "privacy-choices"
  | "shop-sheet";

export type OpenAction = "echo" | "signin" | "feedback" | "privacy-choices" | "shop";

export interface Surface {
  key: SurfaceKey;
  label: string;
  path: string;
  kind: "page" | "overlay";
  /** container: page gutter and the 1344 container. reading: 680px column. form: 560px column. */
  layout: "container" | "reading" | "form";
  open?: OpenAction;
  /** Only meaningful on the live site: the Houses flag is switched off there by an admin setting; a fresh local database has it on. */
  liveOnly?: boolean;
  /** Rules that don't apply here, with the reason. Keep this short: every skip is a hole. */
  skip?: Partial<Record<RuleId, { viewports?: ViewportKey[]; why: string }>>;
}

const PHONE: ViewportKey[] = ["phone-390"];

export const SURFACES: Surface[] = [
  {
    key: "home",
    label: "Home / Looks",
    path: "/",
    kind: "page",
    layout: "container",
    skip: {
      "page-top": {
        viewports: PHONE,
        why: "Phone Home is the immersive photo feed; there is no first line under a bar",
      },
      "title-gap": { viewports: PHONE, why: "Immersive feed" },
      "footer-gap": {
        viewports: PHONE,
        why: "Immersive snap feed; footer is not reachable by scrolling content",
      },
      "below-footer": { viewports: PHONE, why: "Immersive snap feed" },
    },
  },
  {
    key: "echo",
    label: "Echo lane",
    path: "/",
    kind: "page",
    layout: "container",
    open: "echo",
    skip: {
      "page-top": {
        viewports: PHONE,
        why: "Phone Echo lane is the immersive one-look-per-screen lane",
      },
      "title-gap": { viewports: PHONE, why: "Immersive lane" },
      "footer-gap": { viewports: PHONE, why: "Immersive lane" },
      "below-footer": { viewports: PHONE, why: "Immersive lane" },
    },
  },
  {
    key: "look",
    label: "Look detail",
    path: "/looks/seed-elena-late-reservation",
    kind: "page",
    layout: "container",
    skip: {
      "page-top": {
        why: "Look detail is photo-first: the title sits under the 3:4 photo, not under the bar",
      },
      "title-gap": { why: "Photo-first layout" },
    },
  },
  {
    key: "creator",
    label: "Creator profile",
    path: "/@elena-vogt",
    kind: "page",
    layout: "container",
  },
  {
    key: "creator-missing",
    label: "Creator not found",
    path: "/creators/abc",
    kind: "page",
    layout: "container",
  },
  {
    key: "create",
    label: "Create (empty)",
    path: "/create",
    kind: "page",
    layout: "container",
    skip: {
      "page-top": {
        viewports: PHONE,
        why: "Phone Create is a full-screen camera plate under its own bar",
      },
    },
  },
  { key: "you", label: "You (guest)", path: "/login", kind: "page", layout: "container" },
  { key: "privacy", label: "Privacy", path: "/privacy", kind: "page", layout: "reading" },
  { key: "terms", label: "Terms", path: "/terms", kind: "page", layout: "reading" },
  { key: "about", label: "About", path: "/about", kind: "page", layout: "reading" },
  {
    key: "not-found",
    label: "404",
    path: "/does-not-exist-visual-test",
    kind: "page",
    layout: "container",
  },
  { key: "rank", label: "Rank", path: "/rank", kind: "page", layout: "container" },
  {
    key: "houses-off",
    label: "Houses (flag off)",
    path: "/houses",
    kind: "page",
    layout: "container",
    liveOnly: true,
  },
  {
    key: "house-off",
    label: "House apply (flag off)",
    path: "/house",
    kind: "page",
    layout: "form",
    liveOnly: true,
  },
  {
    key: "signin-sheet",
    label: "Sign-in sheet",
    path: "/login",
    kind: "overlay",
    layout: "container",
    open: "signin",
  },
  {
    key: "feedback-sheet",
    label: "Feedback sheet",
    path: "/login",
    kind: "overlay",
    layout: "container",
    open: "feedback",
  },
  {
    key: "privacy-choices",
    label: "Privacy choices",
    path: "/login",
    kind: "overlay",
    layout: "container",
    open: "privacy-choices",
  },
  {
    key: "shop-sheet",
    label: "Shop sheet (phone) / pin sheet (tablet, desktop)",
    path: "/looks/seed-elena-late-reservation",
    kind: "overlay",
    layout: "container",
    open: "shop",
  },
];

const LOOPBACK = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:|\/|$)/;

/** "local" for a loopback BASE_URL (fresh PGlite seed), "live" for anything else. */
export function targetEnv(baseURL: string | undefined): "local" | "live" {
  if (process.env.VISUAL_TARGET_ENV === "local") return "local";
  return baseURL && !LOOPBACK.test(baseURL) ? "live" : "local";
}

/** Surfaces to run for this target. Flag-off Houses pages only exist on live. */
export function surfacesFor(baseURL: string | undefined): Surface[] {
  const env = targetEnv(baseURL);
  return SURFACES.filter((x) => !x.liveOnly || env === "live");
}
