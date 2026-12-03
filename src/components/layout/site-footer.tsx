import { useEffect, useState } from "react";
import { parseFooterIds, visibleFooterLinks, type FooterLink } from "@/config/footer";
import { useConsent } from "@/components/consent/consent-ui";
import { useFeedback } from "@/lib/feedback/store";
import { memoPromise } from "@/lib/loading/memo-promise";
import { useChromeLayout } from "@/lib/pwa/use-wide-layout";
import { useSettingsStore } from "@/lib/settings/store";
import { getSiteConfig } from "@/lib/site/api";
import { setPublicOrigin } from "@/lib/site/public-url";

/**
 * Site footer. Phone and tablet stay an empty landmark until a link is on.
 * Desktop always includes Send feedback. Privacy and Privacy choices stay on.
 */
export function SiteFooter() {
  const adminIds = useSettingsStore((s) => s.footerLinks);
  const chrome = useChromeLayout();
  const { openChoices } = useConsent();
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
    catalog.map((link) => ({ ...link, enabled: link.id === "privacy" || link.enabled || adminOn.has(link.id) })),
  );
  const privacy = links.find((link) => link.id === "privacy");
  const others = links.filter((link) => link.id !== "privacy");
  const feedback = chrome === "desktop";
  const count = (privacy ? 1 : 0) + 1 + others.length + (feedback ? 1 : 0);

  return (
    <footer className="site-footer" data-testid="site-footer" data-links={count}>
      {count > 0 ? (
        <nav aria-label="Footer">
          <ul className="site-footer-list">
            {privacy ? (
              <li>
                <a href="/privacy" data-footer-link="privacy">
                  Privacy
                </a>
              </li>
            ) : null}
            <li>
              <button type="button" className="consent-footer-choice" data-footer-link="privacy-choices" onClick={openChoices}>
                Privacy choices
              </button>
            </li>
            {others.map((link) => (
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