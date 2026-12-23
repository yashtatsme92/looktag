import type { AppSettings } from "./model";

export type FeatureFlagKey = "shopWholeLookPhone" | "privacyPlaceholdersHidden";

export type FeatureFlag = {
  key: FeatureFlagKey & keyof AppSettings;
  label: string;
  helper: string;
  scope: string;
  default: boolean;
};

/** Admin "Feature flags" rows render from this list; a new flag needs only an entry here. */
export const FEATURE_FLAGS: readonly FeatureFlag[] = [
  {
    key: "shopWholeLookPhone",
    label: "Show Shop whole look on phone",
    helper: "Adds a quiet Shop whole look action to the phone Shop sheet. Off by default.",
    scope: "Phone",
    default: false,
  },
  {
    key: "privacyPlaceholdersHidden",
    label: "Hide placeholder text on Privacy",
    helper: "Replaces bracketed legal placeholders on /privacy with neutral copy. On by default.",
    scope: "Privacy",
    default: true,
  },
];

export function flagStatus(on: boolean, flag: Pick<FeatureFlag, "default">): string {
  if (on) return "On";
  return flag.default ? "Off" : "Off · default";
}
