import type { ReactNode } from "react";

/** Collapsed Advanced / History & rules block used at the bottom of admin pages. */
export function AdminDisclosure({
  title,
  children,
  testId,
}: {
  title: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <details className="ops-disclosure" data-testid={testId}>
      <summary className="ops-disclosure-summary">{title}</summary>
      <div className="ops-disclosure-body">{children}</div>
    </details>
  );
}
