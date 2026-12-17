import { useEffect } from "react";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { FollowButton } from "@/components/home/follow-button";
import { useUsernamePicker } from "@/components/looks/username-picker";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { lookViewFrom, shareChannel } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/runtime";
import { getPublicCreator } from "@/lib/looks/looks-read";
import { shareOrCopy } from "@/lib/looks/share";
import { recordShareView } from "@/lib/share/api";
import { absoluteUrl, creatorShareMeta, shareHead } from "@/lib/share-meta";

export const Route = createFileRoute("/@{$username}")({
  ssr: true,
  loader: async ({ params }) => {
    const profile = await getPublicCreator({ data: { username: params.username } });
    const share = await recordShareView({ data: { kind: "creator", id: params.username, found: Boolean(profile) } });
    if (!profile) throw notFound({ headers: { "X-Robots-Tag": "noindex", "Cache-Control": "private, no-store" } });
    if (params.username !== profile.creator.handle) {
      const caseOnly = params.username.toLowerCase() === profile.creator.handle;
      throw redirect({
        href: `/@${profile.creator.handle}`,
        statusCode: caseOnly ? 301 : 302,
        headers: caseOnly ? undefined : { "Cache-Control": "private, no-store" },
      });
    }
    return { profile, origin: share.origin };
  },
  headers: ({ loaderData }) => ({
    "Cache-Control": "private, no-store",
    ...(loaderData?.profile.looks.length ? {} : { "X-Robots-Tag": "noindex" }),
  }),
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Creator not found — Looktag" }, { name: "robots", content: "noindex" }] };
    const { profile, origin } = loaderData;
    const head = shareHead(creatorShareMeta(profile.creator, origin, profile.looks[0]?.images?.card || profile.looks[0]?.imageSrc, profile.avatar));
    if (!profile.looks.length) head.meta = head.meta.map((tag) => "name" in tag && tag.name === "robots" ? { name: "robots", content: "noindex" } : tag);
    return head;
  },
  notFoundComponent: () => (
    <AppShell title="Creator" backTo="/">
      <meta name="robots" content="noindex" />
      <h1 className="font-display text-4xl">Creator not found</h1>
      <Link to="/" className="house-primary mt-6 inline-block">Browse looks</Link>
    </AppShell>
  ),
  component: PublicCreator,
});

function PublicCreator() {
  const { profile, origin } = Route.useLoaderData();
  const { creator, looks, avatar } = profile;
  const { user } = useCurrentUserState();
  const mine = user?.id === creator.userId;
  const { requestUsername, usernamePicker } = useUsernamePicker();
  useEffect(() => {
    track("profile_viewed", { from: lookViewFrom(document.referrer, window.location.origin) });
  }, [creator.userId]);
  async function share() {
    const username = mine ? await requestUsername(user?.displayName || creator.displayName) : creator.handle;
    if (!username) return;
    const result = await shareOrCopy({ title: `${creator.displayName} on Looktag`, url: absoluteUrl(`/@${username}`, origin), kind: "creator" });
    track("profile_shared", { from: "profile", channel: shareChannel(result) });
  }
  return (
    <AppShell title={creator.displayName} backTo="/">
      <div className="mb-6 flex items-center gap-4">
        {avatar ? <img src={avatar} alt="" className="size-16 rounded-full object-cover" /> : <span className="flex size-16 items-center justify-center rounded-full bg-muted text-xl" aria-hidden>{creator.displayName.slice(0, 1).toUpperCase()}</span>}
        <div><h1 className="font-display text-4xl">{creator.displayName}</h1><p className="text-muted-foreground">@{creator.handle}</p></div>
      </div>
      {creator.bio ? <p className="mb-4 whitespace-pre-wrap text-sm">{creator.bio}</p> : null}
      <div className="creator-profile-actions mb-6 flex items-center gap-2">
        {mine ? <Link to="/settings/profile" className="house-ghost">Edit profile</Link> : <FollowButton creatorId={creator.userId} name={creator.displayName} variant="profile" />}
        <button type="button" className="house-ghost" onClick={() => void share()}>Share</button>
      </div>
      {looks.length ? <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {looks.map((look) => <Link key={look.id} to="/looks/$lookId" params={{ lookId: look.id }} aria-label={look.title || "Untitled look"}>
          {look.imageSrc ? <img src={look.images?.card || look.imageSrc} alt={look.title} className="aspect-[3/4] w-full rounded-lg object-cover" /> : <span className="block aspect-[3/4] rounded-lg bg-muted" />}
          <span className="mt-1 block text-sm">{look.title || "Untitled look"}</span>
        </Link>)}
      </div> : <p className="text-muted-foreground">No looks yet</p>}
      {usernamePicker}
    </AppShell>
  );
}
