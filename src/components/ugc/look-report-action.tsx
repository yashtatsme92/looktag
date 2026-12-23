import { useState } from "react";
import { AccountSheet } from "@/components/home/account-sheet";
import { ReportSheet } from "@/components/ugc/report-sheet";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { ownsLook, type Look } from "@/lib/looks/types";

export function LookReportAction({ look }: { look: Look }) {
  const { user } = useCurrentUserState();
  const [reportOpen, setReportOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  if (!look.userId || ownsLook(look, user?.id)) return null;

  return (
    <>
      <button
        type="button"
        className="ugc-text-action"
        onClick={() => {
          if (!user) {
            setSignInOpen(true);
            return;
          }
          setReportOpen(true);
        }}
      >
        Report
      </button>
      <ReportSheet
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="look"
        targetId={look.id}
        title="Tell us what is wrong with this look."
      />
      <AccountSheet
        open={signInOpen}
        onOpenChange={setSignInOpen}
        title="Sign in to report"
        description="Reports stay with your account so we can follow up."
        primary="Continue with email"
        secondary="Cancel"
      />
    </>
  );
}
