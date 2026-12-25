/**
 * Pure rules for a concierge profile link. No token material, no database.
 * A profile link covers 2–5 valid, unbatched claims of one handle that share
 * a claim type (all open, or all email-bound to the same address).
 */
import type { ClaimStatus } from "./model.ts";

export type BatchClaimRow = {
  id: string;
  target_handle: string;
  target_email: string | null;
  status: ClaimStatus;
  batch_id: string | null;
};

export type ProfileLinkDecision = {
  enabled: boolean;
  reason: string;
  claimIds: string[];
  open: boolean;
  email: string | null;
  handle: string;
};

const EMPTY: ProfileLinkDecision = {
  enabled: false,
  reason: "Need 2–5 valid unbatched looks.",
  claimIds: [],
  open: false,
  email: null,
  handle: "",
};

export function profileLinkDecision(claims: BatchClaimRow[]): ProfileLinkDecision {
  if (!claims.length) return EMPTY;
  const handle = claims[0]?.target_handle.trim().toLowerCase() ?? "";
  if (!handle || claims.some((claim) => claim.target_handle.trim().toLowerCase() !== handle)) {
    return { ...EMPTY, handle, reason: "Looks must share one handle." };
  }
  const eligible = claims.filter((claim) => claim.status === "valid" && !claim.batch_id);
  if (eligible.length < 2) {
    const batched = claims.some((claim) => claim.status === "valid" && claim.batch_id);
    return {
      ...EMPTY,
      handle,
      reason: batched && eligible.length === 0
        ? "These looks already have a profile link."
        : "Need 2–5 valid unbatched looks.",
    };
  }
  if (eligible.length > 5) {
    return { ...EMPTY, handle, reason: "A profile link can include 2–5 looks." };
  }
  const emails = new Set(eligible.map((claim) => claim.target_email));
  if (emails.size !== 1) {
    return { ...EMPTY, handle, reason: "Looks must share the same claim type." };
  }
  const email = eligible[0]?.target_email ?? null;
  return {
    enabled: true,
    reason: "",
    claimIds: eligible.map((claim) => claim.id),
    open: email === null,
    email,
    handle,
  };
}

/** Two letters for a square monogram. Never a follower count. */
export function profileMonogram(handle: string): string {
  const parts = handle.trim().replace(/^@/, "").split(/[._\-\s]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  return (parts[0] ?? handle).slice(0, 2).toUpperCase();
}

/** Display label from a handle. Not a stored name and not a stat. */
export function profileLabel(handle: string): string {
  const parts = handle.trim().replace(/^@/, "").split(/[._\-\s]+/).filter(Boolean);
  if (!parts.length) return handle.trim();
  return parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

export function profileBatchPath(token: string): string {
  return `/preview/profile/${encodeURIComponent(token)}`;
}
