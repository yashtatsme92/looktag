import * as Haptics from "expo-haptics";

function safely(run: () => Promise<void> | void) {
  try {
    void Promise.resolve(run()).catch(() => undefined);
  } catch {
    // Web and devices without a haptic engine.
  }
}

export function selectionHaptic() {
  safely(() => Haptics.selectionAsync());
}

export function lightImpact() {
  safely(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}
