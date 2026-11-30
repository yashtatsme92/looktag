import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export function CreatorLink({ userId, handle, className, children }: { userId: string; handle?: string; className?: string; children: ReactNode }) {
  if (handle) return <Link to="/@{$username}" params={{ username: handle }} className={className}>{children}</Link>;
  return <Link to="/creators/$userId" params={{ userId }} className={className}>{children}</Link>;
}
