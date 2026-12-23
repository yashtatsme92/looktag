import { createFileRoute, redirect } from "@tanstack/react-router";
import { LookPageView } from "@/components/looks/look-page-view";
import { parseLookEchoSearch } from "@/lib/home/echo";
import { getLookById } from "@/lib/looks/api";
import { recordShareView } from "@/lib/share/api";
import {
  lookShareMeta,
  notFoundShareHead,
  shareCacheHeaders,
  shareHead,
} from "@/lib/share-meta";

export const Route = createFileRoute("/looks/$lookId")({
  ssr: true,
  validateSearch: (search: Record<string, unknown>) => parseLookEchoSearch(search),
  beforeLoad: ({ search, params }) => {
    if (parseLookEchoSearch(search).echo) {
      throw redirect({ to: "/echo/$lookId", params: { lookId: params.lookId }, replace: true });
    }
  },
  loader: async ({ params }) => {
    try {
      const look = await getLookById({ data: params.lookId });
      const share = await recordShareView({
        data: { kind: "look", id: params.lookId, found: Boolean(look) },
      });
      return { look, origin: share.origin };
    } catch {
      return { look: null, origin: "" };
    }
  },
  headers: ({ loaderData }) => shareCacheHeaders(Boolean(loaderData?.look)),
  head: ({ loaderData }) => {
    const look = loaderData?.look;
    if (!look) return notFoundShareHead("look");
    return shareHead(lookShareMeta(look, loaderData.origin));
  },
  component: LookPage,
});

function LookPage() {
  const { lookId } = Route.useParams();
  const { look: ssrLook } = Route.useLoaderData();
  return <LookPageView lookId={lookId} ssrLook={ssrLook} />;
}
