import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Download } from "lucide-react";
import { toast } from "sonner";
import { ScoutedMark } from "@/components/labels/scouted-mark";
import { Skeleton } from "@/components/ds";
import { FollowButton } from "@/components/home/follow-button";
import { AppShell } from "@/components/layout/app-shell";
import { ScreenTitle } from "@/components/layout/screen-title";
import { LookCard } from "@/components/looks/look-card";
import { ProfileForm } from "@/components/looks/profile-form";
import { SavedLooks } from "@/components/looks/saved-looks";
import { Button } from "@/components/ui/button";
import { isAdminEmail, resolveYouSessionState, youSessionSignedIn } from "@/lib/admin/access";
import { authEnabled, signOut } from "@/lib/auth/client";
import { COPY } from "@/lib/errors/copy";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMyHouse } from "@/lib/labels/api";
import { SCOUTED_FLAG, type FashionLabel } from "@/lib/labels/model";
import { ensureMyProfile, getCreator, type CreatorProfile } from "@/lib/looks/api";
import { emptySelfProfile } from "@/lib/looks/handle";
import { useLooksStore } from "@/lib/looks/store";
import { isEditorialLook, type Look } from "@/lib/looks/types";
import { requestInstallSheet } from "@/lib/pwa/display";
import { useStandaloneDisplay } from "@/lib/pwa/use-display";
import { useSettingsStore } from "@/lib/settings/store";
import { getMyUnpublishedLooks, publishMyLook } from "@/lib/claims/owner-api";
import { getMyPieceStats } from "@/lib/claims/stats-api";
import { userMessage } from "@/lib/errors/user-message";
export const Route = createFileRoute("/settings/profile")({
  component: CreatorPage,
});

function CreatorPage() {
  const { user, isPending } = useCurrentUserState();
  const userId = user?.id ?? "";
  const standalone = useStandaloneDisplay();
  const labelsEnabled = useSettingsStore((s) => s.labelsEnabled);
  const feedFollow = useSettingsStore((s) => s.feedFollow);
  const sessionState = resolveYouSessionState({ user, isPending });
  const admin = sessionState === "admin";
  const [data, setData] = useState<{ creator: CreatorProfile; looks: Look[] } | null | undefined>(
    undefined,
  );
  const [house, setHouse] = useState<FashionLabel | null>(null);
  const [sessionAction, setSessionAction] = useState<"signout" | "switch" | null>(null);
  const [signOutError, setSignOutError] = useState("");
  const [unpublished, setUnpublished] = useState<Look[]>([]);
  const [pieceStats, setPieceStats] = useState<Array<{
    look_id: string;
    title: string;
    piece_id: string;
    piece_name: string;
    day: string;
    views: number;
    saves: number;
    clicks: number;
  }>>([]);
  const [publishingId, setPublishingId] = useState("");
  const mine = youSessionSignedIn(sessionState) && Boolean(user && user.id === userId);
  const allLooks = useLooksStore((s) => s.looks);
  const storeLooks = useMemo(
    () =>
      mine ? allLooks.filter((look) => look.userId === userId && !isEditorialLook(look)) : [],
    [allLooks, mine, userId],
  );

  useEffect(() => {
    if (!mine) {
      setUnpublished([]);
      return;
    }
    let active = true;
    void getMyUnpublishedLooks()
      .then((result) => {
        if (active) setUnpublished(result);
      })
      .catch(() => {
        if (active) setUnpublished([]);
      });
    return () => {
      active = false;
    };
  }, [mine, userId]);

  useEffect(() => {
    if (!mine) {
      setPieceStats([]);
      return;
    }
    let active = true;
    void getMyPieceStats()
      .then((result) => {
        if (active) setPieceStats(result);
      })
      .catch(() => {
        if (active) setPieceStats([]);
      });
    return () => {
      active = false;
    };
  }, [mine, userId]);

  useEffect(() => {
    let alive = true;

    if (user?.id === userId) {
      setData((current) =>
        current ??
        emptySelfProfile({
          userId,
          displayName: user.displayName?.trim() || user.primaryEmail || "You",
        }),
      );
    } else if (!isPending) {
      setData(undefined);
    }

    const failSafe = window.setTimeout(() => {
      if (!alive) return;
      setData((current) => {
        if (current) return current;
        if (user?.id === userId) {
          return emptySelfProfile({
            userId,
            displayName: user.displayName?.trim() || user.primaryEmail || "You",
          });
        }
        return null;
      });
    }, 4000);

    void (async () => {
      try {
        let result = await getCreator({ data: userId });
        if (!result && user?.id === userId) {
          result = await ensureMyProfile({
            data: { displayName: user.displayName?.trim() || user.primaryEmail || "Creator" },
          });
        }
        if (!alive) return;
        if (result) {
          setData(result);
          return;
        }
        if (user?.id === userId) {
          setData(
            emptySelfProfile({
              userId,
              displayName: user.displayName?.trim() || user.primaryEmail || "You",
            }),
          );
          return;
        }
        if (!isPending) setData(null);
      } catch {
        if (!alive) return;
        if (user?.id === userId) {
          setData(
            emptySelfProfile({
              userId,
              displayName: user.displayName?.trim() || user.primaryEmail || "You",
            }),
          );
        } else if (!isPending) {
          setData(null);
        }
      } finally {
        window.clearTimeout(failSafe);
      }
    })();

    return () => {
      alive = false;
      window.clearTimeout(failSafe);
    };
  }, [userId, user?.id, user?.displayName, user?.primaryEmail, isPending]);

  useEffect(() => {
    if (!mine || !labelsEnabled) {
      setHouse(null);
      return;
    }
    let alive = true;
    void getMyHouse()
      .then((row) => {
        if (alive) setHouse(row);
      })
      .catch(() => {
        if (alive) setHouse(null);
      });
    return () => {
      alive = false;
    };
  }, [mine, labelsEnabled, user?.id]);

  if (data === undefined) {
    return (
      <AppShell title="You" largeTitle={mine} backTo={mine ? undefined : "/rank"}>
        <Skeleton className="h-80 rounded-xl" />
      </AppShell>
    );
  }

  if (!data) {
    return (
      <AppShell title="You" backTo="/rank">
        <h1 className="font-display text-4xl">Creator not found</h1>
        <p className="mt-3 text-muted-foreground">
          Rankings only include people who have signed in and published a look.
        </p>
        <Button asChild className="mt-6">
          <Link to="/rank">Back to ranking</Link>
        </Button>
      </AppShell>
    );
  }

  const { creator } = data;
  const looks = mergeLooks(data.looks, mine ? storeLooks : []);
  const lookCount = Math.max(creator.looks, looks.length);
  const pinCount = Math.max(
    creator.pins,
    looks.reduce((sum, look) => sum + look.tags.length, 0),
  );

  return (
    <AppShell title={mine ? "You" : creator.displayName} largeTitle={mine} backTo={mine ? undefined : "/rank"}>
      <ScreenTitle kicker={`@${creator.handle}`}>{creator.displayName}</ScreenTitle>
      {!mine && feedFollow ? <FollowButton creatorId={userId} name={creator.displayName} variant="profile" /> : null}
      {mine ? (
        <div className="mb-4 rounded-xl bg-card p-4 shadow-[var(--shadow-border)]">
          <p className="text-[0.65rem] tracking-[0.14em] text-muted-foreground uppercase">
            {admin ? "System account" : "Signed in"}
          </p>
          <p className="mt-1 text-sm font-medium">
            {admin ? "Admin session active" : "This is your signed-in profile."}
          </p>
          {user?.primaryEmail ? (
            <p className="mt-1 text-sm text-muted-foreground">{user.primaryEmail}</p>
          ) : null}
        </div>
      ) : null}
      {creator.city || creator.bio ? (
        <div className="mb-4">
          {creator.city ? <p className="text-sm text-muted-foreground">{creator.city}</p> : null}
          {creator.bio ? (
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{creator.bio}</p>
          ) : null}
        </div>
      ) : null}
      {labelsEnabled && creator.scouted ? (
        <div className="mb-4 flex items-center gap-2">
          <ScoutedMark />
          <p className="text-sm text-muted-foreground">{SCOUTED_FLAG} — picked by Looktag.</p>
        </div>
      ) : null}
      <dl className="mb-6 grid grid-cols-4 gap-2 text-center">
        <Stat label="Score" value={String(creator.score)} />
        <Stat label="Looks" value={String(lookCount)} />
        <Stat label="Pins" value={String(pinCount)} />
        <Stat label="Compared" value={String(creator.compared)} />
      </dl>

      {mine ? (
        <ProfileForm
          seed={{
            name: creator.displayName,
            handle: creator.handle,
            email: user?.primaryEmail ?? "",
            city: creator.city,
            bio: creator.bio,
            hasPassword: true,
            emailLocked: isAdminEmail(user?.primaryEmail),
          }}
          onSaved={(account) => {
            setData((current) =>
              current
                ? {
                    ...current,
                    creator: {
                      ...current.creator,
                      displayName: account.name,
                      handle: account.handle,
                      city: account.city,
                      bio: account.bio,
                    },
                  }
                : current,
            );
          }}
        />
      ) : null}

      {mine ? (
        <div className="mb-8 overflow-hidden rounded-xl bg-card shadow-[var(--shadow-border)]">
          {!standalone ? (
            <button
              type="button"
              className="flex min-h-14 w-full items-center gap-3 border-t border-border px-4 text-left text-sm font-medium first:border-t-0"
              onClick={() => requestInstallSheet()}
            >
              <Download className="size-4 text-muted-foreground" />
              <span className="flex-1">Get the app</span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          ) : null}
          {authEnabled ? (
            <button
              type="button"
              disabled={sessionAction !== null}
              className="flex min-h-14 w-full items-center gap-3 border-t border-border px-4 text-left text-sm font-medium transition-[box-shadow,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 first:border-t-0 disabled:opacity-60"
              onClick={() => {
                setSessionAction("switch");
                setSignOutError("");
                void signOut("/login").catch(() => {
                  setSessionAction(null);
                  setSignOutError(COPY.signOutFailed);
                });
              }}
            >
              {sessionAction === "switch" ? "Switching account…" : "Switch account"}
            </button>
          ) : null}
          {authEnabled ? (
            <button
              type="button"
              disabled={sessionAction !== null}
              className="flex min-h-14 w-full items-center gap-3 border-t border-border px-4 text-left text-sm font-medium text-destructive transition-[box-shadow,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 first:border-t-0 disabled:opacity-60"
              onClick={() => {
                setSessionAction("signout");
                setSignOutError("");
                void signOut().catch(() => {
                  setSessionAction(null);
                  setSignOutError(COPY.signOutFailed);
                });
              }}
            >
              {sessionAction === "signout" ? "Signing out…" : "Sign out"}
            </button>
          ) : null}
        </div>
      ) : null}
      {signOutError ? (
        <p role="alert" aria-live="assertive" className="mb-6 text-sm text-destructive">
          {signOutError}
        </p>
      ) : null}

      {looks.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {looks.map((look) => (
            <LookCard key={look.id} look={look} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {mine ? "No published looks yet. Create a look to appear on Rank." : "No published looks yet."}
        </p>
      )}

      {mine && unpublished.length > 0 ? (
        <section className="mt-8" aria-labelledby="unpublished-heading">
          <h2 id="unpublished-heading" className="mb-3 font-display text-2xl">Not published</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {unpublished.map((look) => (
              <article key={look.id} className="rounded-xl bg-card p-3 shadow-[var(--shadow-border)]">
                <img className="aspect-[2/3] w-full rounded-lg object-cover" src={look.imageSrc} alt={look.title} />
                <h3 className="mt-3 font-medium">{look.title}</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="outline">
                    <Link to="/looks/$lookId/edit" params={{ lookId: look.id }}>Review</Link>
                  </Button>
                  <Button
                    size="sm"
                    disabled={publishingId === look.id}
                    onClick={() => {
                      setPublishingId(look.id);
                      void publishMyLook({ data: look.id })
                        .then((published) => {
                          setUnpublished((current) => current.filter((item) => item.id !== look.id));
                          setData((current) => current ? {
                            ...current,
                            looks: [published, ...current.looks.filter((item) => item.id !== published.id)],
                            creator: {
                              ...current.creator,
                              looks: current.creator.looks + 1,
                              pins: current.creator.pins + published.tags.length,
                            },
                          } : current);
                          toast.success("Look published");
                        })
                        .catch((failure) => toast.error(userMessage(failure, "Could not publish this look.")))
                        .finally(() => setPublishingId(""));
                    }}
                  >
                    {publishingId === look.id ? "Publishing…" : "Publish"}
                  </Button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {mine && pieceStats.length > 0 ? (
        <section className="mt-8" aria-labelledby="piece-stats-heading">
          <h2 id="piece-stats-heading" className="mb-3 font-display text-2xl">Piece activity</h2>
          <ul className="divide-y divide-border rounded-xl bg-card px-4 shadow-[var(--shadow-border)]">
            {pieceStats.map((row) => (
              <li key={`${row.look_id}:${row.piece_id}:${row.day}`} className="py-3">
                <p className="text-sm font-medium">{row.piece_name} · {row.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {row.day} · {row.views} views · {row.saves} saves · {row.clicks} clicks
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {mine ? <SavedLooks variant="grid" /> : null}
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-card px-1 py-3 shadow-[var(--shadow-border)]">
      <dt className="text-[0.65rem] tracking-[0.12em] text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 font-display text-xl tabular-nums">{value}</dd>
    </div>
  );
}

function mergeLooks(primary: Look[], extra: Look[]) {
  const byId = new Map<string, Look>();
  for (const look of [...extra, ...primary]) byId.set(look.id, look);
  return [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
}
