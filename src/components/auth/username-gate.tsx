import { useEffect } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { usernameGateRedirect } from "@looktag/shared/username-gate";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getUsernamePrompt } from "@/lib/usernames/api";

/** Per-user answer for this page load, so the gate asks the server once. */
const onboardingByUser = new Map<string, Promise<boolean>>();

export function markUsernameOnboardingDone(userId: string) {
  onboardingByUser.set(userId, Promise.resolve(false));
}

export function usernameOnboardingFor(userId: string): Promise<boolean> {
  let pending = onboardingByUser.get(userId);
  if (!pending) {
    pending = getUsernamePrompt().then(
      (prompt) => Boolean(prompt.onboarding),
      () => {
        onboardingByUser.delete(userId);
        return false;
      },
    );
    onboardingByUser.set(userId, pending);
  }
  return pending;
}

/**
 * Brand-new Google / Apple / X accounts pick a username before the rest of the
 * app (owner decision 2026-12-07). Existing accounts are never marked, so they
 * are never sent here.
 */
export function UsernameGate() {
  const { user, isPending } = useCurrentUserState();
  const location = useRouterState({ select: (state) => state.location });
  const navigate = useNavigate();
  const userId = user && !user.isDevFallback ? user.id : null;
  const pathname = location.pathname;
  const search = location.searchStr ?? "";

  useEffect(() => {
    if (isPending || !userId) return;
    let active = true;
    void usernameOnboardingFor(userId).then((onboarding) => {
      if (!active) return;
      const target = usernameGateRedirect({ signedIn: true, onboarding }, pathname, search);
      if (target) void navigate({ href: target, replace: true });
    });
    return () => {
      active = false;
    };
  }, [isPending, userId, pathname, search, navigate]);

  return null;
}
