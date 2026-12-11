import { detectRetailer, hostnameOf } from "@/lib/looks/retailers";
import { track } from "@/lib/analytics/runtime";
import { isValidRetailerDomain } from "@/lib/analytics/allowlist";
import { readBootFromDocument } from "@/lib/consent/client";
import { consentView } from "@/lib/consent/policy";
import type { Look, ProductTag } from "./types";

type PieceEvent = "view" | "save" | "click";

function analyticsAllowed(): boolean {
  if (typeof document === "undefined") return false;
  return consentView(readBootFromDocument()).load;
}

function retailerDomain(url: string): string {
  const host = hostnameOf(url).toLowerCase().replace(/^www\./, "");
  if (isValidRetailerDomain(host)) return host;
  return detectRetailer(url)?.domains[0] ?? "";
}

function send(event: PieceEvent, lookId: string, pieceIds: string[]): void {
  if (typeof window === "undefined" || !analyticsAllowed() || pieceIds.length === 0) return;
  const input = {
    lookId,
    pieceIds: [...new Set(pieceIds)],
    event,
  };
  void fetch("/api/v1/piece-events", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
    keepalive: true,
  }).catch(() => undefined);
}

function posthogEvent(name: "piece_viewed" | "piece_saved" | "piece_clicked", look: Look, piece: ProductTag): void {
  if (!analyticsAllowed()) return;
  track(name, {
    look_id: look.id,
    piece_id: piece.id,
    retailer_domain: retailerDomain(piece.url),
  });
}

export function recordPieceViews(look: Look): void {
  const pieces = look.tags.filter((piece) => piece.id);
  if (!pieces.length) return;
  for (const piece of pieces) posthogEvent("piece_viewed", look, piece);
  send("view", look.id, pieces.map((piece) => piece.id));
}

export function recordPieceSaves(look: Look): void {
  for (const piece of look.tags) posthogEvent("piece_saved", look, piece);
  send("save", look.id, look.tags.map((piece) => piece.id));
}

export function recordPieceClick(lookId: string, pieceId: string): void {
  send("click", lookId, [pieceId]);
}

export function trackPieceClick(look: Look, piece: ProductTag): void {
  posthogEvent("piece_clicked", look, piece);
  recordPieceClick(look.id, piece.id);
}

export function trackPieceTap(look: Look, piece?: ProductTag): void {
  track("pin_tapped", {
    look_id: look.id,
    ...(piece ? { piece_id: piece.id, retailer_domain: retailerDomain(piece.url) } : {}),
  });
}
