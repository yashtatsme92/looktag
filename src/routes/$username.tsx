import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { FollowButton } from "@/components/home/follow-button";
import { ProfileSafetyActions } from "@/components/ugc/profile-safety-actions";
import { ProfileStats } from "@/components/profile/profile-stats";
import { useUsernamePicker } from "@/components/looks/username-picker";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { lookViewFrom, shareChannel } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/runtime";
import { getPublicCreator } from "@/lib/looks/looks-read";
import { canLookupPublicCreatorHandle } from "@/lib/looks/handle";
import type { CreatorProfile } from "@/lib/looks/looks-shared";
import { ShareSheet } from "@/components/looks/share-sheet";
import { StoryCardModal, creatorStoryTarget } from "@/components/looks/story-card-preview";
import { shareOrCopy, shareUsesSheet } from "@/lib/looks/share";
import { refreshFollowCountDeltas, updateFollowCountDeltas, type FollowCountChange } from "@/lib/home/profile-follow";
import { recordShareView } from "@/lib/share/api";
import { absoluteUrl, creatorShareMeta, shareHead } from "@/lib/share-meta";

const missingHandleHeaders = { "X-Robots-Tag": "noindex", "Cache-Control": "private, no-store" };

export const Route = createFileRoute("/$username")({
  ssr: true,
  preloadStaleTime: 0,
  beforeLoad: ({ params }) => {
    if (!canLookupPublicCreatorHandle(params.username)) {
      throw notFound({ routeId: "__root__", headers: missingHandleHeaders });
    }
  },
  loader: {
    staleReloadMode: "blocking",
    handler: async ({ params }) => {
      const profile = await getPublicCreator({ data: { username: params.username } });
      const share = await recordShareView({ data: { kind: "creator", id: params.username, found: Boolean(profile) } });
      if (!profile) throw notFound({ headers: missingHandleHeaders });
      if (params.username !== profile.creator.handle) {
        const caseOnly = params.username.toLowerCase() === profile.creator.handle;
        throw redirect({
          href: `/${profile.creator.handle}`,
          statusCode: caseOnly ? 301 : 302,
          headers: caseOnly ? undefined : { "Cache-Control": "private, no-store" },
        });
      }
      return { profile, origin: share.origin };
    },
  },
  headers: ({ loaderData }) => ({
    "Cache-Control": "private, no-store",
    ...(loaderData?.profile.looks.length ? {} : { "X-Robots-Tag": "noindex" }),
  }),
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Creator not found — Looktag" }, { name: "robots", content: "noindex" }] };
    const { profile, origin } = loaderData;
    const head = shareHead(creatorShareMeta(profile.creator, origin));
    if (!profile.looks.length) head.meta = head.meta.map((tag) => "name" in tag && tag.name === "robots" ? { name: "robots", content: "noindex" } : tag);
    return head;
  },
  notFoundComponent: () => (
    <AppShell title="Creator" backTo="/">
      <meta name="robots" content="noindex" />
      <h1 className="font-display text-4xl">Creator not found</h1>
      <Link to="/" className="house-primary house-primary-inline mt-6">Browse looks</Link>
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
  const [storyOpen, setStoryOpen] = useState(false);
  const [storyHandle, setStoryHandle] = useState(creator.handle);
  const [useSheet, setUseSheet] = useState(true);
  useEffect(() => {
    track("profile_viewed", { from: lookViewFrom(document.referrer, window.location.origin) });
  }, [creator.userId]);
  useLayoutEffect(() => {
    const sync = () => {
      setUseSheet(shareUsesSheet(window.innerWidth, document.documentElement.classList.contains("native-app")));
    };
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);
  async function share() {
    const username = mine ? await requestUsername(user?.displayName || creator.displayName) : creator.handle;
    if (!username) return;
    const result = await shareOrCopy({ title: `${creator.displayName} on Looktag`, url: absoluteUrl(`/${username}`, origin), kind: "creator" });
    track("profile_shared", { from: "profile", channel: shareChannel(result) });
  }
  async function openStory() {
    const username = mine ? await requestUsername(user?.displayName || creator.displayName) : creator.handle;
    if (!username) return;
    setStoryHandle(username);
    setStoryOpen(true);
  }
  const story = creatorStoryTarget(storyHandle);
  return (
    <AppShell title={creator.displayName} backTo="/">
      <div className="creator-profile">
        <CreatorSummary key={creator.userId} creator={creator} avatar={avatar} mine={mine} lookCount={Math.max(creator.lookCount ?? 0, looks.length)} onShare={() => void share()} onStory={() => void openStory()} />
      </div>
      {looks.length ? <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {looks.map((look) => <Link key={look.id} to="/looks/$lookId" params={{ lookId: look.id }} aria-label={look.title || "Untitled look"}>
          {look.imageSrc ? <img src={look.images?.card || look.imageSrc} alt={look.title} className="aspect-[3/4] w-full rounded-lg object-cover" /> : <span className="block aspect-[3/4] rounded-lg bg-muted" />}
          <span className="mt-1 block text-sm">{look.title || "Untitled look"}</span>
        </Link>)}
      </div> : <p className="text-muted-foreground">No looks yet</p>}
      {usernamePicker}
      {useSheet ? (
        <ShareSheet
          open={storyOpen}
          onClose={() => setStoryOpen(false)}
          title={creator.displayName}
          url={story.linkUrl}
          kind="creator"
          story={story}
          initialStep="story"
        />
      ) : (
        <StoryCardModal open={storyOpen} onClose={() => setStoryOpen(false)} story={story} />
      )}
    </AppShell>
  );
}

function CreatorSummary({ creator, avatar, mine, lookCount, onShare, onStory }: {
  creator: CreatorProfile;
  avatar: string;
  mine: boolean;
  lookCount: number;
  onShare: () => void;
  onStory: () => void;
}) {
  const [baseline, setBaseline] = useState(creator);
  const [changes, setChanges] = useState({ committed: 0, pending: 0 });
  if (baseline !== creator) {
    setBaseline(creator);
    setChanges(refreshFollowCountDeltas);
  }
  const onFollowCountChange = useCallback<FollowCountChange>((delta, phase) => {
    setChanges((current) => updateFollowCountDeltas(current, delta, phase));
  }, []);

  return (
    <>
      <div className="mb-4 flex items-start gap-4">
        {avatar ? <img src={avatar} alt="" className="size-16 shrink-0 rounded-full object-cover" /> : <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-muted text-xl" aria-hidden>{creator.displayName.slice(0, 1).toUpperCase()}</span>}
        <div className="min-w-0">
          <h1 className="break-words font-display text-4xl">{creator.displayName}</h1>
          <p className="break-words text-muted-foreground">@{creator.handle}</p>
          <ProfileStats count={lookCount} followerCount={creator.followerCount === undefined ? undefined : Math.max(0, creator.followerCount + changes.committed + changes.pending)} label="look" />
        </div>
      </div>
      {creator.bio ? <p className="mb-4 whitespace-pre-wrap text-sm">{creator.bio}</p> : null}
      <div className="creator-profile-actions mb-6 flex flex-wrap items-center gap-2">
        {mine ? <Link to="/settings/profile" className="house-ghost">Edit profile</Link> : <FollowButton creatorId={creator.userId} name={creator.displayName} variant="profile" onFollowCountChange={onFollowCountChange} />}
        <button type="button" className="house-ghost" onClick={onShare}>Share</button>
        <button type="button" className="house-ghost" onClick={onStory}>Story card</button>
      </div>
      {mine ? null : <ProfileSafetyActions userId={creator.userId} name={creator.displayName} />}
    </>
  );
}
