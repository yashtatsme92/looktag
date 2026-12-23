import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronLeft, Download } from "lucide-react";
import { InstallSheet } from "@/components/layout/install-sheet";
import { FeedbackHost } from "@/components/feedback/feedback-host";
import { NativeHeader } from "@/components/layout/native-header";
import { NativePortalProvider } from "@/components/layout/native-portal";
import { ConsentPhoneDock } from "@/components/consent/consent-ui";
import { SiteFooter } from "@/components/layout/site-footer";
import { StatusBar } from "@/components/layout/status-bar";
import { TabBar } from "@/components/layout/tab-bar";
import { WebHeader } from "@/components/layout/web-header";
import { Button } from "@/components/ui/button";
import { useCatalogStore } from "@/lib/looks/catalog";
import { useLooksStore } from "@/lib/looks/store";
import { getRouteApi } from "@tanstack/react-router";
import { authEnabled } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { mergeDeviceIntoAccount, useAccountLibrary } from "@/lib/account/library";
import { requestInstallSheet, startInstallCapture } from "@/lib/pwa/display";
import { useStandaloneDisplay } from "@/lib/pwa/use-display";
import { useSettingsStore } from "@/lib/settings/store";
import { useChromeLayout } from "@/lib/pwa/use-wide-layout";
import { COPY, offlineNow } from "@/lib/errors/copy";
import { isCreatorHandlePath } from "@/lib/looks/handle";

export type AppShellProps = {
  children: ReactNode;
  title?: string;
  backTo?: string;
  onBack?: () => void;
  trailing?: ReactNode;
  largeTitle?: boolean;
  flush?: boolean;
  /** Echo home draws its own bar over the plate. */
  header?: "bar" | "hidden";
};

const TAB_ROOTS = new Set(["/", "/create", "/rank", "/login", "/houses", "/welcome"]);
const rootRouteApi = getRouteApi("__root__");

function isTabRoot(pathname: string) {
  if (TAB_ROOTS.has(pathname)) return true;
  return pathname.startsWith("/creators/");
}

/** Create and Edit run full-screen: no tab bar, with or without the keyboard. */
function isFocusedRoute(pathname: string) {
  // The one-time pick-a-username step is a gate: no tabs to wander off to.
  return pathname === "/create" || pathname === "/welcome" || (pathname.startsWith("/looks/") && pathname.endsWith("/edit"));
}

function inferTitle(pathname: string) {
  if (pathname === "/") return "Looks";
  if (pathname === "/create") return "Create";
  if (pathname === "/rank") return "Rank";
  if (pathname === "/houses") return "Houses";
  if (pathname === "/login") return "You";
  if (pathname === "/admin") return "Admin";
  if (pathname === "/admin/shops") return "Shops";
  if (pathname === "/admin/studio") return "Settings";
  if (pathname === "/admin/observability") return "Signals";
  if (pathname === "/admin/houses") return "Houses";
  if (pathname === "/admin/claims") return "Claims";
  if (pathname === "/admin/reports") return "Reports";
  if (pathname === "/admin/look" || pathname === "/design") return "Look";
  if (pathname.endsWith("/edit")) return "Edit";
  if (pathname.startsWith("/looks/")) return "Look";
  if (/^\/houses\/[^/]+\/[^/]+\/[^/]+/.test(pathname)) return "Style";
  if (/^\/houses\/[^/]+\/[^/]+/.test(pathname)) return "Line";
  if (pathname.startsWith("/houses/")) return "House";
  if (pathname.startsWith("/creators/")) return "You";
  if (isCreatorHandlePath(pathname)) return "Creator";
  return "Looktag";
}

function inferBackTo(pathname: string) {
  if (isTabRoot(pathname) && pathname !== "/admin") return undefined;
  const houseParts = pathname.split("/").filter(Boolean);
  if (houseParts[0] === "houses" && houseParts.length >= 4) {
    return `/houses/${houseParts[1]}/${houseParts[2]}`;
  }
  if (houseParts[0] === "houses" && houseParts.length >= 3) {
    return `/houses/${houseParts[1]}`;
  }
  if (pathname.startsWith("/houses/")) return "/houses";
  if (pathname === "/admin") return "/";
  if (pathname.startsWith("/admin")) return "/admin";
  if (pathname.endsWith("/edit")) {
    const lookId = pathname.split("/").filter(Boolean)[1];
    return lookId ? `/looks/${lookId}` : "/";
  }
  return "/";
}

export function AppShell({ children, title, backTo, onBack, trailing, largeTitle, flush, header = "bar" }: AppShellProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const hydrateLooks = useLooksStore((s) => s.hydrate);
  const applySeedContentFlag = useLooksStore((s) => s.applySeedContentFlag);
  const hydrateCatalog = useCatalogStore((s) => s.hydrate);
  const hydrateSettings = useSettingsStore((s) => s.hydrate);
  const seedContentEnabled = rootRouteApi.useRouteContext({ select: (ctx) => ctx.seedContentEnabled });
  const { user } = useCurrentUserState();
  const standalone = useStandaloneDisplay();
  const chrome = useChromeLayout();
  const screenRef = useRef<HTMLDivElement>(null);
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);
  const [offline, setOffline] = useState(false);

  useLayoutEffect(() => {
    setPortalEl(screenRef.current);
  }, []);

  useEffect(() => {
    applySeedContentFlag(seedContentEnabled === true);
    hydrateLooks();
    hydrateCatalog();
    hydrateSettings();
    startInstallCapture();
  }, [applySeedContentFlag, hydrateLooks, hydrateCatalog, hydrateSettings, seedContentEnabled]);

  useEffect(() => {
    if (!authEnabled) return;
    if (!user?.id) {
      useAccountLibrary.getState().clear();
      return;
    }
    // A new account is gated until it picks a username; the merge retries on the next screen.
    void mergeDeviceIntoAccount(user.id).catch(() => {});
  }, [user?.id]);

  useEffect(() => {
    const sync = () => setOffline(offlineNow());
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const root = largeTitle ?? isTabRoot(pathname);
  const resolvedTitle = title ?? inferTitle(pathname);
  const resolvedBack = backTo ?? inferBackTo(pathname);
  const headerTrailing =
    trailing ??
    (pathname === "/" && !standalone ? (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-11 native-only-action"
        aria-label="Get the app"
        onClick={() => requestInstallSheet()}
      >
        <Download className="size-5" />
      </Button>
    ) : null);

  return (
    <div className="app-frame" data-chrome={chrome}>
      <WebHeader />
      <NativePortalProvider element={portalEl}>
        <div ref={screenRef} className="native-screen" id="native-screen" data-header={header} data-focused={isFocusedRoute(pathname) ? "true" : undefined}>
          <StatusBar />
          {header === "hidden" ? null : (
            <NativeHeader
              title={resolvedTitle}
              backTo={resolvedBack}
              onBack={onBack}
              trailing={headerTrailing}
              root={root}
            />
          )}
          <main id="native-main" data-scroll-restoration-id="native-main" className={flush ? "native-main native-main-flush" : "native-main"}>
            {offline ? (
              <p className="offline-banner" role="status" aria-live="polite">
                {COPY.offline}
              </p>
            ) : null}
            {resolvedBack === "/admin" && chrome !== "phone" ? (
              <Link to="/admin" className="wide-back" aria-label="Admin">
                <ChevronLeft className="size-5" strokeWidth={1.8} />
                <span>Admin</span>
              </Link>
            ) : null}
            {children}
            <SiteFooter />
          </main>
          <ConsentPhoneDock />
          {isFocusedRoute(pathname) ? null : <TabBar />}
          <InstallSheet />
          <FeedbackHost />
        </div>
      </NativePortalProvider>
    </div>
  );
}
