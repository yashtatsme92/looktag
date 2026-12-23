import { Skeleton } from "@/components/ds/skeleton";
import { useDelayedLoad } from "@/lib/loading/delayed-load";
import { settleLoad } from "@/lib/loading/test-delay";
import { countLabel, getMyInsights, type CreatorInsights } from "@/lib/looks/insights-api";

const EMPTY: CreatorInsights = { totalViews: 0, totalShopClicks: 0, looks: [], pieces: [] };

/** Loads the signed-in creator's counts. Skeleton honours the 250ms delay via useDelayedLoad. */
export function useCreatorInsights(userId: string | null, reloadKey: number) {
  const load = useDelayedLoad(() => settleLoad(userId ? getMyInsights() : Promise.resolve(EMPTY)), {
    cacheKey: userId ? `you:insights:${userId}:${reloadKey}` : "you:insights:guest",
  });
  return { phase: load.phase, data: load.phase === "ready" ? (load.data ?? EMPTY) : null };
}

export function lookCountsLabel(insights: CreatorInsights | null, lookId: string): string {
  const row = insights?.looks.find((look) => look.lookId === lookId);
  if (!row) return "";
  return `${countLabel(row.views, "view", "views")} · ${countLabel(row.shopClicks, "Shop click", "Shop clicks")}`;
}

export function CreatorInsightsSummary({ phase, data }: { phase: string; data: CreatorInsights | null }) {
  if (phase === "skeleton") {
    return (
      <section className="you-looks-section you-insights" aria-busy="true">
        <Skeleton className="skeleton-draft-row" />
      </section>
    );
  }
  if (!data || data.looks.length === 0) return null;
  const pieces = data.pieces.filter((piece) => piece.shopClicks > 0).slice(0, 5);
  return (
    <section className="you-looks-section you-insights" aria-labelledby="you-insights-heading" data-testid="you-insights">
      <h2 id="you-insights-heading" className="you-kicker">Insights</h2>
      <p className="you-insights-total">
        {countLabel(data.totalViews, "view", "views")} · {countLabel(data.totalShopClicks, "Shop click", "Shop clicks")}
      </p>
      {pieces.length > 0 ? (
        <ul className="you-insights-pieces" aria-label="Most shopped pieces">
          {pieces.map((piece) => (
            <li key={`${piece.lookId}:${piece.pieceId}`} className="you-insights-piece">
              <span className="you-insights-piece-name">
                {piece.label}
                {piece.brand ? <span className="you-insights-piece-sub"> · {piece.brand}</span> : null}
                {piece.retailerDomain ? <span className="you-insights-piece-sub"> · {piece.retailerDomain}</span> : null}
              </span>
              <span className="you-insights-piece-count">{countLabel(piece.shopClicks, "click", "clicks")}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="you-draft-meta">Shop clicks on your pieces show up here.</p>
      )}
    </section>
  );
}
