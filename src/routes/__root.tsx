import { useEffect } from "react";
import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { UsernameGate } from "@/components/auth/username-gate";
import { Toaster } from "sonner";
import { AuthProvider } from "@/lib/auth/provider";
import { AnalyticsBridge } from "@/lib/analytics/bridge";
import { ConsentProvider } from "@/components/consent/consent-ui";
import { readBootFromDocument, type ConsentBoot } from "@/lib/consent/client";
import { housesDataAttr, readHousesFromDocument } from "@/lib/settings/houses-chrome";
import { readSeedContentFromDocument, seedContentDataAttr } from "@/lib/looks/seed-content";
import { TelemetryProvider } from "@/lib/observability/client";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { BootSplash, StaticBootSplash } from "@/components/layout/boot-splash";
import { ThemeSync } from "@/components/layout/theme-sync";
import { LookOriginTracker } from "@/components/layout/look-origin-tracker";
import { ScrollRestore } from "@/components/layout/scroll-restore";
import { ViewportLock } from "@/components/layout/viewport-lock";
import { BOOT_MAX_WAIT_MS, BOOT_ROUTE_READY_EVENT, BOOT_STATIC_FINISH_EVENT, earlySharePathExpression } from "@/lib/pwa/boot";
import { parseThemeId, DEFAULT_THEME, readStoredTheme } from "@/lib/design/themes";
import { withTimeout } from "@/lib/login-next";
import { APP_VIEWPORT } from "@/lib/pwa/viewport";
import {
  DEFAULT_SPLASH,
  EARLY_CHROME_SCRIPT,
  parseSplashId,
  readStoredSplash,
} from "@/lib/pwa/splash";
import { appBuiltAt, appVersion, currentAppCommit } from "@/lib/build-info";
import { canonicalOrigin, siteJsonLd } from "@/lib/share-meta";
import { serializeJsonLd } from "@/lib/serialize-json-ld";
import appCss from "../styles.css?url";
import phase1aCss from "../styles.phase1-a.css?url";

// Dev-only e2e cleanup. `import.meta.env.DEV` is false in the production build,
// so this module and its server function are left out of that bundle.
if (import.meta.env.DEV) {
  void import("@/lib/e2e/delete-signed-up-user");
}

const APP_NAME = "Looktag";
const STARTUP_IMAGES = [
  [
    "1179x2556",
    "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3)",
  ],
  [
    "1170x2532",
    "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3)",
  ],
  [
    "1290x2796",
    "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3)",
  ],
  [
    "1284x2778",
    "(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3)",
  ],
  [
    "1206x2622",
    "(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3)",
  ],
  [
    "1320x2868",
    "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3)",
  ],
  [
    "750x1334",
    "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2)",
  ],
  [
    "1125x2436",
    "(device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3)",
  ],
  [
    "1242x2688",
    "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3)",
  ],
  [
    "828x1792",
    "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2)",
  ],
  [
    "640x1136",
    "(device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2)",
  ],
  [
    "1668x2388",
    "(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2)",
  ],
  [
    "1640x2360",
    "(device-width: 820px) and (device-height: 1180px) and (-webkit-device-pixel-ratio: 2)",
  ],
  [
    "2048x2732",
    "(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2)",
  ],
] as const;

type SessionUser = { id: string; email: string | null } | null;

/** Last session seen by this document. Client navigations reuse it and do not refetch. */
let sessionCache: SessionUser | undefined;
let sessionLoaded = false;

const fetchSessionUser = createServerFn({ method: "GET" }).handler(async () => {
  const { getSessionUser } = await import("@/lib/auth/verify.server");
  const u = await getSessionUser();
  return u ? { id: u.id, email: u.email } : null;
});

const fetchChrome = createServerFn({ method: "GET" }).handler(async () => {
  const { readSettings } = await import("@/lib/settings/store.server");
  const settings = await readSettings();
  return {
    splashId: settings.splashId,
    themeId: settings.themeId,
    labelsEnabled: settings.labelsEnabled,
    seedContentEnabled: settings.seedContentEnabled,
  };
});

const CONSENT_BOOT_FALLBACK: ConsentBoot = {
  region: "eu",
  stored: { value: null, basis: null, at: null, version: null },
  gpc: false,
};

/** Classify CF-IPCountry once per document and remember it for client navigations. */
const fetchConsentBoot = createServerFn({ method: "GET" }).handler(async (): Promise<ConsentBoot> => {
  const { getRequest, setCookie } = await import("@tanstack/react-start/server");
  const { classifyCountry, countryFromHeaders, gpcFromHeaders } = await import("@/lib/consent/region");
  const { storedFromCookieHeader } = await import("@/lib/consent/cookies");
  const { CONSENT_MAX_AGE_SECONDS, REGION_COOKIE } = await import("@/lib/consent/policy");
  const request = getRequest();
  const region = classifyCountry(countryFromHeaders(request.headers));
  const stored = storedFromCookieHeader(request.headers.get("cookie"));
  const gpc = gpcFromHeaders(request.headers);
  try {
    const secure = new URL(request.url).protocol === "https:";
    setCookie(REGION_COOKIE, region, {
      path: "/",
      httpOnly: false,
      secure,
      sameSite: "lax",
      maxAge: CONSENT_MAX_AGE_SECONDS,
    });
  } catch {
    // The region is still on the document. A missed cookie must not fail the page.
  }
  return { region, stored, gpc };
});

export const Route = createRootRoute({
  beforeLoad: async () => {
    // Never block a client navigation on the session round trip. The value is
    // not read by the tree; auth uses authClient. Awaiting it froze the old
    // page at full opacity until the fetch returned, so the tap had no dim.
    if (typeof document !== "undefined") {
      const sessionUser = sessionCache ?? null;
      if (!sessionLoaded) {
        sessionLoaded = true;
        void withTimeout(fetchSessionUser(), 2000, null).then((user) => {
          sessionCache = user ?? null;
        });
      }
      return {
        sessionUser,
        splashId: readStoredSplash(),
        themeId: readStoredTheme(),
        consentBoot: readBootFromDocument(),
        labelsEnabled: readHousesFromDocument(),
        seedContentEnabled: readSeedContentFromDocument(),
      };
    }
    const sessionUser = await withTimeout(fetchSessionUser(), 2000, null);
    sessionCache = sessionUser ?? null;
    const chrome = await withTimeout(fetchChrome(), 800, {
      splashId: DEFAULT_SPLASH,
      themeId: DEFAULT_THEME,
      labelsEnabled: undefined as boolean | undefined,
      seedContentEnabled: false,
    });
    const consentBoot = await withTimeout(fetchConsentBoot(), 800, CONSENT_BOOT_FALLBACK);
    return {
      sessionUser,
      splashId: parseSplashId(chrome?.splashId),
      themeId: parseThemeId(chrome?.themeId),
      consentBoot: consentBoot ?? CONSENT_BOOT_FALLBACK,
      labelsEnabled: typeof chrome?.labelsEnabled === "boolean" ? chrome.labelsEnabled : undefined,
      seedContentEnabled: chrome?.seedContentEnabled === true,
    };
  },
  head: ({ match, matches }) => {
    const splashId = parseSplashId(match.context.splashId);
    return {
      meta: [
        { charSet: "utf-8" },
        {
          name: "viewport",
          content: APP_VIEWPORT,
        },
        { title: APP_NAME },
        {
          name: "description",
          content:
            "Shoppable looks on the web and on your phone. Pin product pages from Zalando, Zara, COS and more — tap a piece to shop its product page.",
        },
        { name: "theme-color", content: "#F4F4F4" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-title", content: APP_NAME },
        { name: "apple-mobile-web-app-status-bar-style", content: "default" },
        { name: "format-detection", content: "telephone=no" },
        { name: "app-version", content: appVersion },
        { name: "app-commit", content: currentAppCommit() },
        { name: "app-built-at", content: appBuiltAt },
      ],
      links: [
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
        { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
        {
          rel: "preload",
          as: "font",
          type: "font/woff2",
          href: "/fonts/playfair-display-latin-500-italic.woff2",
          crossOrigin: "anonymous",
        },
        {
          rel: "preload",
          as: "font",
          type: "font/woff2",
          href: "/fonts/figtree-latin-500-normal.woff2",
          crossOrigin: "anonymous",
        },
        {
          rel: "preload",
          as: "style",
          href: "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,500;1,600&family=Figtree:ital,wght@0,400;0,500;0,600;1,400&display=block",
          crossOrigin: "anonymous",
        },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,500;1,600&family=Figtree:ital,wght@0,400;0,500;0,600;1,400&display=block",
        },
        { rel: "stylesheet", href: appCss },
        { rel: "stylesheet", href: phase1aCss },
        { rel: "manifest", href: "/__grok/manifest.webmanifest" },
        { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
        ...STARTUP_IMAGES.map(([size, media]) => ({
          rel: "apple-touch-startup-image",
          href: `/splash/${splashId}-${size}.png`,
          media: `${media} and (orientation: portrait)`,
        })),
      ],
      scripts: [
        { children: EARLY_CHROME_SCRIPT },
        ...(!matches.some((routeMatch) => routeMatch.pathname.startsWith("/preview/"))
          ? [{ type: "application/ld+json", children: serializeJsonLd(siteJsonLd(canonicalOrigin())) }]
          : []),
      ],
    };
  },
  component: RootDocument,
});

function RoutePendingDim() {
  const status = useRouterState({ select: (state) => state.status });
  useEffect(() => {
    const root = document.documentElement;
    if (status === "pending") {
      delete root.dataset.routeReady;
      root.classList.add("route-pending");
    } else {
      root.dataset.routeReady = "true";
      root.classList.remove("route-pending", "route-skeleton");
      window.dispatchEvent(new Event(BOOT_ROUTE_READY_EVENT));
    }
  }, [status]);
  return null;
}

function RootDocument() {
  const ctx = Route.useRouteContext();
  const splashId = parseSplashId(ctx.splashId);
  const themeId = parseThemeId(ctx.themeId);
  const housesAttr = housesDataAttr(ctx.labelsEnabled);
  const seedContentAttr = seedContentDataAttr(ctx.seedContentEnabled);
  return (
    <html
      lang="en"
      className="antialiased"
      data-splash={splashId}
      data-theme={themeId}
      data-houses={housesAttr}
      data-seed-content={seedContentAttr}
      data-lt-region={ctx.consentBoot?.region ?? "eu"}
      data-lt-gpc={ctx.consentBoot?.gpc ? "1" : "0"}
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
      </head>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var r=document.documentElement;if(window.matchMedia("(display-mode: standalone)").matches||navigator.standalone){r.classList.add("standalone")}var wide=window.matchMedia("(min-width: 768px)");var desk=window.matchMedia("(min-width: 1024px)");function layout(){if(r.classList.contains("native-app")){r.classList.remove("layout-web");r.setAttribute("data-chrome","phone");return}var w=wide.matches;r.classList.toggle("layout-web",w);r.setAttribute("data-chrome",w?(desk.matches?"desktop":"tablet"):"phone")}layout();if(wide.addEventListener){wide.addEventListener("change",layout);desk.addEventListener("change",layout)}var k="looktag-boot-v1";function go(){if(r.classList.contains("boot-done"))return;if(r.classList.contains("boot-react")){window.dispatchEvent(new Event("${BOOT_STATIC_FINISH_EVENT}"));return}r.classList.add("boot-done");try{sessionStorage.setItem(k,"done")}catch(e){}}if(sessionStorage.getItem(k)==="done"){go();return}var p=location.pathname;if(${earlySharePathExpression()}){go();return}document.addEventListener("pointerdown",function(e){var t=e.target;if(t&&t.closest&&t.closest(".boot-splash"))go()},true);setTimeout(go,${BOOT_MAX_WAIT_MS})}catch(e){}})();`,
          }}
        />
        {/*
          Pins are in the server HTML before React hydrates. A tap that lands in that gap
          would be lost, so remember the pin and replay it once the look plate is interactive.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){document.addEventListener("click",function(e){try{var t=e.target;var pin=t&&t.closest?t.closest(".look-plate .tag-pin[data-tag-id]"):null;if(!pin)return;var plate=pin.closest(".look-plate");if(!plate||plate.getAttribute("data-pins-ready")==="true")return;var id=pin.getAttribute("data-tag-id");if(id)window.__looktagEarlyPinTap={id:id,path:location.pathname}}catch(x){}},true)})();`,
          }}
        />
        <StaticBootSplash variant={splashId} />
        <PreviewHostBridge />
        <AuthProvider>
          <TelemetryProvider>
            <ConsentProvider boot={ctx.consentBoot ?? CONSENT_BOOT_FALLBACK}>
              <AnalyticsBridge />
              <UsernameGate />
              <ThemeSync />
              <ViewportLock />
              <ScrollRestore />
              <LookOriginTracker />
              <RoutePendingDim />
              <BootSplash initialSplash={splashId}>
                <Outlet />
              </BootSplash>
            </ConsentProvider>
          </TelemetryProvider>
        </AuthProvider>
        <Toaster
          position="top-center"
          offset="var(--toast-offset)"
          mobileOffset="var(--toast-offset)"
          toastOptions={{
            classNames: {
              toast:
                "bg-card text-card-foreground border-border font-sans shadow-[var(--shadow-border-hover)]",
            },
          }}
        />
        <Scripts />
      </body>
    </html>
  );
}
