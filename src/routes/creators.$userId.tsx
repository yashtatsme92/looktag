import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { getPublicCreator } from "@/lib/looks/looks-read";
import { recordShareView } from "@/lib/share/api";
import { isLabelUserId } from "@/lib/labels/model";

export const Route = createFileRoute("/creators/$userId")({
  ssr: true,
  loader: async ({ params }) => {
    if (isLabelUserId(params.userId)) throw redirect({ to: "/houses/$labelId", params: { labelId: params.userId }, statusCode: 302 });
    const profile = await getPublicCreator({ data: { userId: params.userId } });
    if (!profile) {
      await recordShareView({ data: { kind: "creator", id: params.userId, found: false } });
      throw notFound({ headers: { "X-Robots-Tag": "noindex", "Cache-Control": "private, no-store" } });
    }
    throw redirect({ href: `/@${profile.creator.handle}`, statusCode: 302, headers: { "Cache-Control": "private, no-store" } });
  },
  headers: () => ({ "X-Robots-Tag": "noindex", "Cache-Control": "private, no-store" }),
  notFoundComponent: () => <AppShell title="Creator" backTo="/"><meta name="robots" content="noindex" /><h1>Creator not found</h1><Link to="/">Browse looks</Link></AppShell>,
});
