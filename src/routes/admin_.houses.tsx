import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AdminGate } from "@/components/admin/admin-gate";
import { AppShell } from "@/components/layout/app-shell";
import { useSettingsStore } from "@/lib/settings/store";
import { SaveStatus } from "@/components/ds/save-status";
import { InlineLoadError } from "@/components/errors/load-error";
import { SkeletonAdminRow } from "@/components/ds/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { listAdminHouses, setHouseStatus, setLabelScouted, type AdminHouse } from "@/lib/labels/api";
import { houseQueueActions, queueStatusLabel, type HouseQueueAction } from "@/lib/labels/model";
import { userMessage } from "@/lib/errors/user-message";
import { useDelayedLoad } from "@/lib/loading/delayed-load";
import { useOptimisticSave } from "@/lib/loading/optimistic";
import { settleLoad } from "@/lib/loading/test-delay";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin_/houses")({ component: AdminHousesPage });

function AdminHousesPage() {
  return (
    <AdminGate>
      <HousesAdmin />
    </AdminGate>
  );
}

function HousesAdmin() {
  const labelsEnabled = useSettingsStore((s) => s.labelsEnabled);
  const hydrated = useSettingsStore((s) => s.hydrated);
  const load = useDelayedLoad(() => settleLoad(listAdminHouses()), { cacheKey: "admin:houses" });
  const [houses, setHouses] = useState<AdminHouse[]>([]);

  useEffect(() => {
    if (load.phase === "ready" && load.data) setHouses(load.data);
  }, [load.phase, load.data]);

  function patchHouse(saved: AdminHouse | null) {
    if (!saved) return;
    setHouses((current) => current.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)));
  }

  const waiting = useMemo(() => houses.filter((house) => house.status === "pending"), [houses]);
  const rest = useMemo(() => houses.filter((house) => house.status !== "pending"), [houses]);

  if (hydrated && !labelsEnabled) {
    return (
      <AppShell title="Houses" backTo="/admin">
        <div className="ops-stage">
          <h1 className="ops-title">Houses</h1>
          <p className="ops-lead">Houses are off. Turn them on in Settings to manage applications.</p>
          <Link to="/admin/studio" className="ops-row">
            <span className="ops-row-title">Settings</span>
            <span className="ops-row-note">Sign-up · Flags · Footer</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Houses" backTo="/admin">
      <div className="ops-board">
        <h1 className="ops-title">Houses</h1>
        <Queue
          title="Waiting"
          houses={waiting}
          phase={load.phase}
          empty="No applications right now."
          onPatch={patchHouse}
        />
        <Queue
          title="All houses"
          houses={rest}
          phase={load.phase}
          empty="No houses yet."
          onPatch={patchHouse}
        />
      </div>
    </AppShell>
  );
}

function Queue({
  title,
  houses,
  phase,
  empty,
  onPatch,
}: {
  title: string;
  houses: AdminHouse[];
  phase: "ready" | "waiting" | "skeleton" | "error";
  empty: string;
  onPatch: (house: AdminHouse) => void;
}) {
  return (
    <section className="ops-queue">
      <h2 className="ops-section">{title}</h2>
      {phase === "error" ? <InlineLoadError /> : null}
      {phase === "ready" && houses.length === 0 ? <p className="ops-lead">{empty}</p> : null}
      {phase === "skeleton" || (phase === "ready" && houses.length > 0) ? (
        <div className="ops-table" role="table" aria-label={title}>
          <div className="ops-thead" role="row">
            <span>House</span>
            <span>Status</span>
            <span>Scouted</span>
            <span>Actions</span>
          </div>
          {phase === "skeleton" ? (
            <>
              <SkeletonAdminRow />
              <SkeletonAdminRow />
              <SkeletonAdminRow />
            </>
          ) : (
            houses.map((house) => (
              <HouseRow key={house.id} house={house} onPatch={onPatch} />
            ))
          )}
        </div>
      ) : null}
    </section>
  );
}

function HouseRow({ house, onPatch }: { house: AdminHouse; onPatch: (house: AdminHouse) => void }) {
  const actions = houseQueueActions(house.status).filter((action) => action.id !== "scouted");
  const live = house.status === "approved" || house.status === "disabled";
  return (
    <div className="ops-qrow" role="row" data-layout={live ? "live" : "buttons"} data-actions={actions.length}>
      <div className="ops-qhouse">
        <p className="ops-qname">{house.name}</p>
        <p className="ops-qcity">{house.city || "City not set"}</p>
        {house.status === "rejected" && house.declineReason ? (
          <p className="ops-qcity house-decline-reason">{house.declineReason}</p>
        ) : null}
      </div>
      <div className="ops-qbadge">
        <span className="ops-badge" data-status={house.status}>
          {queueStatusLabel(house.status)}
        </span>
      </div>
      <div className={cn("ops-qscout", house.status === "disabled" && "muted")}>
        <ScoutSwitch house={house} onPatch={onPatch} />
      </div>
      <div className="ops-qactions">
        {actions.map((action) => (
          <StatusAction key={action.id} house={house} action={action} onPatch={onPatch} />
        ))}
      </div>
    </div>
  );
}

function StatusAction({
  house,
  action,
  onPatch,
}: {
  house: AdminHouse;
  action: HouseQueueAction;
  onPatch: (house: AdminHouse) => void;
}) {
  const save = useOptimisticSave();
  const [declineOpen, setDeclineOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [declineBusy, setDeclineBusy] = useState(false);
  const [declineError, setDeclineError] = useState("");
  const reasonReady = reason.trim().length > 0;

  async function confirmDecline() {
    if (!reasonReady || !action.status) return;
    setDeclineBusy(true);
    setDeclineError("");
    try {
      const saved = await setHouseStatus({
        data: { id: house.id, status: action.status, reason: reason.trim() },
      });
      if (!saved) throw new Error("Could not update house.");
      onPatch({ ...house, ...saved });
      setDeclineOpen(false);
      setReason("");
    } catch (error) {
      setDeclineError(userMessage(error, "Could not decline the house."));
    } finally {
      setDeclineBusy(false);
    }
  }

  return (
    <span className="ops-qaction">
      <button
        type="button"
        className={cn("ops-sm", action.id === "approve" || action.id === "enable" ? "ops-sm-solid" : "ops-sm-ghost")}
        aria-label={`${action.label} ${house.name}`}
        onClick={() => {
          if (!action.status) return;
          if (action.id === "decline") {
            setReason("");
            setDeclineError("");
            setDeclineOpen(true);
            return;
          }
          const previous = house;
          void save.run(
            async () => {
              const saved = await setHouseStatus({ data: { id: house.id, status: action.status! } });
              if (!saved) throw new Error("Could not update house.");
              return saved;
            },
            () => onPatch(previous),
            (saved) => onPatch({ ...house, ...saved }),
          );
        }}
      >
        {action.label}
      </button>
      <SaveStatus phase={save.phase} error={save.error} />
      {action.id === "decline" ? (
        <Dialog
          open={declineOpen}
          onOpenChange={(open) => {
            if (declineBusy) return;
            setDeclineOpen(open);
            if (!open) {
              setReason("");
              setDeclineError("");
            }
          }}
        >
          <DialogContent className="max-w-[480px]">
            <DialogTitle>Decline this application?</DialogTitle>
            <DialogDescription>Give a reason the house can act on. They can edit and resubmit.</DialogDescription>
            <label className="studio-label" htmlFor={`decline-reason-${house.id}`}>
              Reason
            </label>
            <textarea
              id={`decline-reason-${house.id}`}
              className="studio-area"
              rows={3}
              required
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            {declineError ? (
              <p role="alert" className="ops-lead">
                {declineError}
              </p>
            ) : null}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                className="house-primary"
                disabled={declineBusy || !reasonReady}
                onClick={() => void confirmDecline()}
              >
                {declineBusy ? "Saving…" : "Decline"}
              </button>
              <button
                type="button"
                className="house-ghost"
                disabled={declineBusy}
                onClick={() => setDeclineOpen(false)}
              >
                Cancel
              </button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </span>
  );
}

function ScoutSwitch({ house, onPatch }: { house: AdminHouse; onPatch: (house: AdminHouse) => void }) {
  const save = useOptimisticSave();
  const serverOn = house.status === "approved" && house.scouted;
  const [on, setOn] = useState(serverOn);
  useEffect(() => setOn(serverOn), [serverOn]);
  if (house.status !== "approved" && house.status !== "disabled") {
    return (
      <span className="ops-qcity" aria-hidden>
        —
      </span>
    );
  }
  const locked = house.status === "disabled";
  return (
    <>
      <span className="ops-scout-label">Scouted</span>
      <button
        type="button"
        role="switch"
        className={cn("ops-switch", !on && "off")}
        aria-checked={on}
        aria-disabled={locked || undefined}
        disabled={locked}
        aria-label={`Scouted, ${house.name}`}
        onClick={() => {
          if (locked) return;
          const next = !on;
          const previous = on;
          setOn(next);
          void save.run(
            async () => {
              const saved = await setLabelScouted({ data: { id: house.id, scouted: next } });
              if (!saved) throw new Error("Could not update Scouted.");
              return saved;
            },
            () => setOn(previous),
            (saved) => onPatch({ ...house, ...saved }),
          );
        }}
      />
      <SaveStatus phase={save.phase} error={save.error} />
    </>
  );
}
