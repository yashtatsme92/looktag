import { useEffect, useLayoutEffect, useState } from "react";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/app-shell";
import { FollowButton } from "@/components/home/follow-button";
import { ProfileSafetyActions } from "@/components/ugc/profile-safety-actions";
import { useUsernamePicker } from "@/components/looks/username-picker";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { lookViewFrom, shareChannel } from "@/lib/analytics/events";
import { track } from "@/lib/analytics/runtime";
import { getPublicCreator } from "@/lib/looks/looks-read";
import { canLookupPublicCreatorHandle } from "@/lib/looks/handle";
import type { Look } from "@/lib/looks/types";
import { ShareSheet } from "@/components/looks/share-sheet";
import { StoryCardModal, creatorStoryTarget } from "@/components/looks/story-card-preview";
import { shareOrCopy, shareUsesSheet } from "@/lib/looks/share";
import { recordShareView } from "@/lib/share/api";
import { absoluteUrl, creatorShareMeta, shareHead } from "@/lib/share-meta";
import { instagramHref, profileLinkLabel } from "@/lib/profile/link";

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
  const [copied, setCopied] = useState(false);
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
    if (result === "copied") {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }
  async function openStory() {
    const username = mine ? await requestUsername(user?.displayName || creator.displayName) : creator.handle;
    if (!username) return;
    setStoryHandle(username);
    setStoryOpen(true);
  }
  const story = creatorStoryTarget(storyHandle);
  const lookCount = Math.max(creator.lookCount ?? 0, looks.length);
  const shareFilled = mine && looks.length > 0;
  return (
    <AppShell title={creator.displayName} backTo="/">
      <article className="storefront creator-profile">
        <header className="storefront-head">
          <StorefrontMark name={creator.displayName} avatar={avatar} />
          <div className="storefront-copy">
            <h1 className="storefront-name">{creator.displayName}</h1>
            <p className="storefront-handle">@{creator.handle}</p>
            {creator.bio ? <p className="storefront-bio">{creator.bio}</p> : null}
            <StorefrontLinks linkUrl={creator.linkUrl} instagramHandle={creator.instagramHandle} />
          </div>
          <div className="creator-profile-actions storefront-actions">
            {mine ? (
              <Link to="/settings/profile" className="house-ghost">Edit profile</Link>
            ) : (
              <FollowButton creatorId={creator.userId} name={creator.displayName} variant="storefront" />
            )}
            <button
              type="button"
              className={`${shareFilled ? "house-primary" : "house-ghost"} storefront-share${copied ? " storefront-share-copied" : ""}`}
              onClick={() => void share()}
              aria-live="polite"
            >
              {copied ? "Link copied" : "Share"}
            </button>
            <button type="button" className="house-ghost" onClick={() => void openStory()}>Story card</button>
          </div>
        </header>
        {mine ? null : <ProfileSafetyActions userId={creator.userId} name={creator.displayName} />}
        <div className="storefront-rule" />
        <p className="storefront-count">Looks · {lookCount} {lookCount === 1 ? "look" : "looks"}</p>
        {looks.length ? <LookGrid looks={looks} /> : <EmptyStorefront mine={mine} name={creator.displayName} />}
      </article>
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

function StorefrontMark({ name, avatar }: { name: string; avatar: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "L";
  if (avatar) return <img src={avatar} alt="" className="storefront-mark" />;
  return <span className="storefront-mark" aria-hidden>{initials}</span>;
}

function StorefrontLinks({ linkUrl, instagramHandle }: { linkUrl: string; instagramHandle: string }) {
  const label = linkUrl ? profileLinkLabel(linkUrl) : "";
  if (!label && !instagramHandle) return null;
  return (
    <div className="storefront-links">
      {label ? (
        <a className="storefront-link" href={linkUrl} target="_blank" rel="noopener noreferrer nofollow ugc">
          {label} <span aria-hidden>↗</span>
        </a>
      ) : null}
      {instagramHandle ? (
        <a className="storefront-link" href={instagramHref(instagramHandle)} target="_blank" rel="noopener noreferrer nofollow ugc">
          @{instagramHandle} <span aria-hidden>↗</span>
        </a>
      ) : null}
    </div>
  );
}

function LookGrid({ looks }: { looks: Look[] }) {
  return (
    <div className="storefront-grid">
      {looks.map((look) => (
        <Link key={look.id} to="/looks/$lookId" params={{ lookId: look.id }} className="storefront-tile" aria-label={look.title || "Untitled look"}>
          {look.imageSrc ? (
            <img src={look.images?.card || look.imageSrc} alt="" className="storefront-photo" />
          ) : (
            <span className="storefront-photo storefront-photo-empty" />
          )}
          <span className="storefront-title">{look.title || "Untitled look"}</span>
        </Link>
      ))}
    </div>
  );
}

function EmptyStorefront({ mine, name }: { mine: boolean; name: string }) {
  const first = name.trim().split(/\s+/)[0] || "They";
  if (mine) {
    return (
      <div className="storefront-empty">
        <h2>Your page is ready for its first look</h2>
        <p>Share a look and this page becomes the link in your bio.</p>
        <Link to="/create" className="house-primary storefront-empty-cta">Create first look</Link>
      </div>
    );
  }
  return (
    <div className="storefront-empty storefront-empty-visitor">
      <h2>No looks published yet</h2>
      <p>{first} hasn't shared a look yet. Check back soon.</p>
      <Link to="/" className="house-ghost">Explore Looks</Link>
    </div>
  );
}
