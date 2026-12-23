import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ReportSheet } from "@/components/ugc/report-sheet";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { blockUser, listBlockedUsers, unblockUser } from "@/lib/ugc/client";
import { useLooksStore } from "@/lib/looks/store";

export function ProfileSafetyActions({ userId, name }: { userId: string; name: string }) {
  const { user } = useCurrentUserState();
  const [reportOpen, setReportOpen] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user || user.id === userId) return;
    let cancelled = false;
    void listBlockedUsers()
      .then((ids) => {
        if (!cancelled) setBlocked(ids.includes(userId));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user, userId]);

  if (!user || user.id === userId) return null;

  async function toggleBlock() {
    if (busy) return;
    setBusy(true);
    try {
      if (blocked) {
        await unblockUser(userId);
        setBlocked(false);
        toast.message("Unblocked.");
      } else {
        await blockUser(userId);
        setBlocked(true);
        useLooksStore.setState((state) => ({
          looks: state.looks.filter((look) => look.userId !== userId),
        }));
        toast.message("Blocked. Their looks are hidden from your feed.");
      }
    } catch (error) {
      toast.message(error instanceof Error ? error.message : "Could not update that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ugc-profile-actions">
      <button type="button" className="ugc-text-action" onClick={() => setReportOpen(true)}>
        Report
      </button>
      <button type="button" className="ugc-text-action" onClick={() => void toggleBlock()} disabled={busy}>
        {blocked ? "Unblock" : "Block"}
      </button>
      <ReportSheet
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="user"
        targetId={userId}
        title={`Tell us what is wrong with ${name}.`}
      />
    </div>
  );
}
