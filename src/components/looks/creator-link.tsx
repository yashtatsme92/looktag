import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { isLabelUserId } from "@/lib/labels/model";

export function CreatorLink({ userId, handle, className, children }: { userId: string; handle?: string; className?: string; children: ReactNode }) {
  if (isLabelUserId(userId)) return <Link to="/houses/$labelId" params={{ labelId: userId }} className={className}>{children}</Link>;
  if (handle) return <Link to="/@{$username}" params={{ username: handle }} className={className}>{children}</Link>;
  return <Link to="/creators/$userId" params={{ userId }} className={className}>{children}</Link>;
}
