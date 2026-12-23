import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal/legal-page";
import { getPrivacyPage } from "@/lib/site/api";

/** Privacy is on by default. The page resolves even if other footer links are off. */
export const Route = createFileRoute("/privacy")({
  loader: async () => getPrivacyPage(),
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
