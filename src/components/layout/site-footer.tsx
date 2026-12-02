import { useEffect, useState } from "react";
import { parseFooterIds, visibleFooterLinks, type FooterLink } from "@/config/footer";
import { useFeedback } from "@/lib/feedback/store";
import { memoPromise } from "@/lib/loading/memo-promise";
import { useChromeLayout } from "@/lib/pwa/use-wide-layout";
import { useSettingsStore } from "@/lib/settings/store";
import { getSiteConfig } from "@/lib/site/api";
import { setPublicOrigin } from "@/lib/site/public-url";

/**
 * Site footer. Phone and tablet stay an empty landmark until a link is on.
 * Desktop always includes Send feedback.
 */
export function SiteFooter() {
  const adminIds = useSettingsStore((s) => s.footerLinks);
  const chrome = useChromeLayout();
  const [catalog, setCatalog] = useState<FooterLink[]>([]);

  useEffect(() => {
    let live = true;
    void memoPromise("site-config", () => getSiteConfig())
      .then((config) => {
        setPublicOrigin(config.appUrl);
        if (live) setCatalog(config.footer);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const adminOn = new Set(parseFooterIds(adminIds, () => {}));
  const links = visibleFooterLinks(
    catalog.map((link) => ({ ...link, enabled: link.enabled || adminOn.has(link.id) })),
  );
  const feedback = chrome === "desktop";

  return (
    <footer className="site-footer" data-testid="site-footer" data-links={links.length}>
      {links.length > 0 || feedback ? (
        <nav aria-label="Footer">
          <ul className="site-footer-list">
            {links.map((link) => (
              <li key={link.id}>
                <a
                  href={link.href}
                  data-footer-link={link.id}
                  {...(link.external && !link.href.startsWith("mailto:")
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                >
                  {link.label}
                </a>
              </li>
            ))}
            {feedback ? (
              <li>
                <button
                  type="button"
                  className="site-footer-feedback"
                  data-testid="footer-feedback"
                  onClick={() => useFeedback.getState().show("footer")}
                >
                  Send feedback
                </button>
              </li>
            ) : null}
          </ul>
        </nav>
      ) : null}
    </footer>
  );
}
