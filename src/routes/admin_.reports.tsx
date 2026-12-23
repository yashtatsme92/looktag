import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AdminGate } from "@/components/admin/admin-gate";
import { AppShell } from "@/components/layout/app-shell";
import { AdminNav } from "@/components/observability/admin-nav";

type AdminReport = {
  id: string;
  reporterUserId: string;
  targetType: "look" | "user";
  targetId: string;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
};

export const Route = createFileRoute("/admin_/reports")({
  component: AdminReportsPage,
  headers: () => ({
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
  }),
  head: () => ({
    meta: [
      { title: "Reports · Admin · Looktag" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

function AdminReportsPage() {
  return (
    <AdminGate>
      <AppShell title="Reports" backTo="/admin">
        <AdminNav current="reports" />
        <ModerationQueue />
      </AppShell>
    </AdminGate>
  );
}

function ModerationQueue() {
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/v1/admin/reports?status=open", { credentials: "same-origin" });
    if (!response.ok) {
      setError("Could not load reports.");
      return;
    }
    const body = (await response.json()) as { reports?: AdminReport[] };
    setReports(Array.isArray(body.reports) ? body.reports : []);
    setError("");
  }

  useEffect(() => {
    void load();
  }, []);

  async function patch(id: string, status: "resolved" | "dismissed", hideLook = false) {
    setBusyId(id);
    try {
      const response = await fetch(`/api/v1/admin/reports/${encodeURIComponent(id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status, hideLook }),
      });
      if (!response.ok) {
        setError("Could not update that report.");
        return;
      }
      setReports((current) => current.filter((report) => report.id !== id));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="ops-stage">
      <h1 className="ops-title">Moderation</h1>
      <p className="ops-lead">Open reports from people using Looktag.</p>
      {error ? <p className="text-sm text-muted-foreground">{error}</p> : null}
      {reports.length === 0 && !error ? <p className="text-muted-foreground">No open reports.</p> : null}
      <ul className="ugc-queue">
        {reports.map((report) => (
          <li key={report.id} className="ugc-queue-item">
            <p className="ugc-queue-kicker">
              {report.targetType} · {report.reason}
            </p>
            <p className="ugc-queue-target">{report.targetId}</p>
            {report.details ? <p className="text-sm">{report.details}</p> : null}
            <div className="ugc-queue-actions">
              <button
                type="button"
                className="house-ghost"
                disabled={busyId === report.id}
                onClick={() => void patch(report.id, "resolved")}
              >
                Resolve
              </button>
              <button
                type="button"
                className="house-ghost"
                disabled={busyId === report.id}
                onClick={() => void patch(report.id, "dismissed")}
              >
                Dismiss
              </button>
              {report.targetType === "look" ? (
                <button
                  type="button"
                  className="house-ghost"
                  disabled={busyId === report.id}
                  onClick={() => void patch(report.id, "resolved", true)}
                >
                  Hide look
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
