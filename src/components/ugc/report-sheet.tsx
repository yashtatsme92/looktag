import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { REPORT_REASONS, type ReportReason, type ReportTargetType } from "@/lib/ugc/validate";
import { REPORT_REASON_LABELS, submitReport } from "@/lib/ugc/client";

export function ReportSheet({
  open,
  onOpenChange,
  targetType,
  targetId,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTargetType;
  targetId: string;
  title: string;
}) {
  const [reason, setReason] = useState<ReportReason>("spam");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    if (busy) return;
    setBusy(true);
    try {
      await submitReport({ targetType, targetId, reason, details });
      toast.message("Thanks. We'll review this.");
      setDetails("");
      onOpenChange(false);
    } catch (error) {
      toast.message(error instanceof Error ? error.message : "Could not send that. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report</DialogTitle>
          <DialogDescription>{title}</DialogDescription>
        </DialogHeader>
        <fieldset className="ugc-reason-list">
          <legend className="sr-only">Reason</legend>
          {REPORT_REASONS.map((value) => (
            <label key={value} className="ugc-reason">
              <input
                type="radio"
                name="ugc-reason"
                value={value}
                checked={reason === value}
                onChange={() => setReason(value)}
              />
              <span>{REPORT_REASON_LABELS[value]}</span>
            </label>
          ))}
        </fieldset>
        <Textarea
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          maxLength={1000}
          placeholder="Optional details"
          aria-label="Optional details"
        />
        <DialogFooter>
          <button type="button" className="house-ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button type="button" className="house-primary ugc-submit" onClick={() => void send()} disabled={busy}>
            {busy ? "Sending…" : "Send report"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
