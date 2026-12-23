import { createFileRoute, redirect } from "@tanstack/react-router";

/** Instagram breaks on @ in captions. /@<handle> stays as a permanent alias of /<handle>. */
export const Route = createFileRoute("/@{$username}")({
  ssr: true,
  beforeLoad: ({ params, location }) => {
    const search = location.searchStr?.startsWith("?") ? location.searchStr : "";
    const hash = location.hash?.startsWith("#") ? location.hash : "";
    throw redirect({
      href: `/${params.username}${search}${hash}`,
      statusCode: 301,
    });
  },
});
