import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { EchoPageView } from "@/components/echo/echo-page";
import { getEchoPage } from "@/lib/echo/api";
import { recordShareView } from "@/lib/share/api";
import { echoShareMeta, notFoundShareHead, shareCacheHeaders, shareHead } from "@/lib/share-meta";

export const Route = createFileRoute("/echo/$lookId")({
  ssr: true,
  loader: async ({ params }) => {
    const result = await getEchoPage({ data: params.lookId });
    const share = await recordShareView({
      data: { kind: "echo", id: params.lookId, found: Boolean(result) },
    });
    if (!result) throw notFound();
    return { result, origin: share.origin };
  },
  headers: ({ loaderData }) => shareCacheHeaders(Boolean(loaderData?.result)),
  head: ({ loaderData }) => {
    const result = loaderData?.result;
    if (!result) return notFoundShareHead("look");
    return shareHead(echoShareMeta(result.source, loaderData.origin));
  },
  notFoundComponent: EchoMissing,
  component: EchoLookPage,
});

function EchoLookPage() {
  const { result } = Route.useLoaderData();
  return (
    <AppShell title={`More like ${result.source.title || "this look"}`} backTo={`/looks/${result.source.id}`} flush header="hidden">
      <EchoPageView result={result} />
    </AppShell>
  );
}

function EchoMissing() {
  return (
    <AppShell title="Look" backTo="/">
      <h1 className="font-display text-4xl">Look not found</h1>
      <p className="mt-3 text-muted-foreground">It may have been deleted.</p>
      <Link to="/" className="house-primary mt-6 inline-block">
        Back to Looks
      </Link>
    </AppShell>
  );
}
