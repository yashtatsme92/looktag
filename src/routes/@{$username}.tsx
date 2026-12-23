import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { isUnsafeAtHandleParam } from "@/lib/looks/handle";

/** Instagram breaks on @ in captions. /@<handle> stays as a permanent alias of /<handle>. */
export const Route = createFileRoute("/@{$username}")({
  ssr: true,
  beforeLoad: ({ params, location }) => {
    if (isUnsafeAtHandleParam(params.username)) {
      throw notFound({ headers: { "X-Robots-Tag": "noindex", "Cache-Control": "private, no-store" } });
    }
    const search = location.searchStr?.startsWith("?") ? location.searchStr : "";
    const hash = location.hash?.startsWith("#") ? location.hash : "";
    throw redirect({
      href: `/${params.username}${search}${hash}`,
      statusCode: 301,
    });
  },
});
