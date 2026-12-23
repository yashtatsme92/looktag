import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { AccountSheet } from "@/components/home/account-sheet";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/ds";
import { useAdminStatus } from "@/lib/admin/admin-status";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { FEED_FEATURES, feedModulesNote } from "@/lib/home/engagement";
import { useSettingsStore } from "@/lib/settings/store";

type HubItem = {
  to:
    | "/admin/claims"
    | "/admin/feed"
    | "/admin/shops"
    | "/admin/usernames"
    | "/admin/reports"
    | "/admin/houses"
    | "/admin/studio"
    | "/admin/observability";
  title: string;
  note: string;
};

function HubRow({ item, linked }: { item: HubItem; linked: boolean }) {
  const body = (
    <>
      <span className="ops-row-title">{item.title}</span>
      <span className="ops-row-note">{item.note}</span>
    </>
  );
  if (!linked) {
    return (
      <div className="ops-row" aria-hidden>
        {body}
      </div>
    );
  }
  return (
    <Link to={item.to} className="ops-row">
      {body}
    </Link>
  );
}

export function AdminHubBody({ linked }: { linked: boolean }) {
  const labelsEnabled = useSettingsStore((s) => s.labelsEnabled);
  const feedOn = useSettingsStore((s) => FEED_FEATURES.filter((feature) => s[feature.key]).length);

  const operations: HubItem[] = [
    { to: "/admin/claims", title: "Claims", note: "Creator previews · Links" },
    { to: "/admin/feed", title: "Feed & discovery", note: feedModulesNote(feedOn) },
    { to: "/admin/shops", title: "Shops", note: "Catalog · Sources" },
    { to: "/admin/usernames", title: "Usernames", note: "Handles · Moderation" },
    { to: "/admin/reports", title: "Reports", note: "UGC · Moderation" },
    ...(labelsEnabled ? [{ to: "/admin/houses" as const, title: "Houses", note: "Approve · Scouted" }] : []),
  ];
  const system: HubItem[] = [
    { to: "/admin/studio", title: "Settings", note: "Sign-up · Flags · Footer" },
    { to: "/admin/observability", title: "Signals", note: "Observability · Health" },
  ];

  return (
    <div className="ops-stage">
      <h1 className="ops-title">Admin</h1>
      <p className="ops-lead">System tools.</p>
      <nav aria-label="Admin pages" data-testid="admin-pages">
        <section className="ops-hub-section" aria-labelledby="admin-operations">
          <h2 className="ops-section" id="admin-operations">
            Operations
          </h2>
          {operations.map((item) => (
            <HubRow key={item.to} item={item} linked={linked} />
          ))}
        </section>
        <section className="ops-hub-section" aria-labelledby="admin-system">
          <h2 className="ops-section" id="admin-system">
            Settings & system
          </h2>
          {system.map((item) => (
            <HubRow key={item.to} item={item} linked={linked} />
          ))}
        </section>
      </nav>
    </div>
  );
}

export function SessionSplit({ mode = "split", children }: { mode?: "split" | "admin"; children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.dataset.session;
    root.dataset.session = mode;
    return () => {
      if (previous) root.dataset.session = previous;
      else delete root.dataset.session;
    };
  }, [mode]);
  return <>{children}</>;
}

function useSkeletonAfter(pending: boolean, delayMs = 300) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!pending) {
      setShow(false);
      return;
    }
    const timer = window.setTimeout(() => setShow(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [pending, delayMs]);
  return pending && show;
}

export function AdminGate({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const adminStatus = useAdminStatus(user?.id);
  const checking = isPending || (Boolean(user) && adminStatus === "pending");
  const showSkeleton = useSkeletonAfter(checking);

  if (checking) {
    return (
      <AppShell title="Admin" backTo="/">
        {showSkeleton ? <Skeleton className="h-48 rounded-xl" /> : null}
      </AppShell>
    );
  }

  if (!user) {
    return (
      <SessionSplit>
        <AppShell title="Admin" backTo="/" header="hidden">
          <AdminHubBody linked={false} />
          <AccountSheet
              open
              onOpenChange={(open) => {
                if (!open) void navigate({ to: "/" });
              }}
              title="Sign in for admin"
              description="Cancel returns. Operator tools stay behind AdminGate."
              primary="Continue with email"
              secondary="Cancel"
              next={pathname}
            />
        </AppShell>
      </SessionSplit>
    );
  }

  if (adminStatus !== "admin") {
    return (
      <SessionSplit>
        <AppShell title="Admin" backTo="/" header="hidden">
          <div className="ops-stage">
            <h1 className="ops-title">Admins only</h1>
            <p className="ops-lead">This area is for the Looktag team.</p>
            <Link to="/login" className="house-exit">
              Back to You
            </Link>
          </div>
        </AppShell>
      </SessionSplit>
    );
  }

  return <SessionSplit mode="admin">{children}</SessionSplit>;
}