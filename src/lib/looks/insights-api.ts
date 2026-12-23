import { getBearerToken } from "@/lib/auth/client";

export type CreatorInsights = {
  totalViews: number;
  totalShopClicks: number;
  looks: Array<{ lookId: string; title: string; imageSrc: string; views: number; shopClicks: number; topRetailer: string | null }>;
  pieces: Array<{ lookId: string; pieceId: string; label: string; brand: string; retailerDomain: string | null; shopClicks: number }>;
};

export async function getMyInsights(): Promise<CreatorInsights> {
  const headers: Record<string, string> = { accept: "application/json" };
  // Live previews sign in with a bearer token instead of the session cookie.
  const bearer = getBearerToken();
  if (bearer) headers.authorization = `Bearer ${bearer}`;
  const response = await fetch("/api/v1/me/insights", { credentials: "same-origin", headers });
  if (!response.ok) throw new Error(response.status === 401 ? "Sign in to see your insights." : "Could not load insights.");
  return (await response.json()) as CreatorInsights;
}

export function countLabel(n: number, one: string, many: string): string {
  return `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
}
