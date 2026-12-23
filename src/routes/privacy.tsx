import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal/legal-page";
import { isFooterLinkOn } from "@/lib/site/api";

/** Privacy is on by default. The page resolves even if other footer links are off. */
export const Route = createFileRoute("/privacy")({
  loader: async () => {
    const result = await isFooterLinkOn({ data: "privacy" });
    const impressum = await isFooterLinkOn({ data: "impressum" });
    const { readSettings } = await import("@/lib/settings/store.server");
    const settings = await readSettings();
    return {
      contactEmail: result.contactEmail,
      privacyPlaceholdersHidden: settings.privacyPlaceholdersHidden,
      impressumOn: impressum.on,
    };
  },
  head: () => ({ meta: [{ title: "Privacy — Looktag" }] }),
  component: function Page() {
    const { contactEmail, privacyPlaceholdersHidden, impressumOn } = Route.useLoaderData();
    return (
      <LegalPage
        kind="privacy"
        email={contactEmail}
        privacyPlaceholdersHidden={privacyPlaceholdersHidden}
        impressumOn={impressumOn}
      />
    );
  },
});
