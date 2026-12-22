import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { withSpan } from "@/lib/observability/instrument";
import {
  aiSearchCost,
  clampImageDataUrl,
  consumeAiSearchQuota,
  requireAiSearchUserId,
  type AiSearchKind,
} from "./limits";
import { aiAvailable, readAiApiKey } from "@/lib/providers/ai";
import { searchOffers } from "./suggest-search";
import { withServerSearchConfig } from "./suggest-engines";
import { clampPercent, identifyPin, pieceSearchQueries, readLookPhoto } from "./suggest-vision";
import type { SuggestedPiece, SuggestSearchConfig } from "./suggest-types";
import { COPY } from "../errors/copy.ts";

export type {
  CatalogShop,
  SuggestSearchConfig,
  SuggestedOffer,
  SuggestedPiece,
} from "./suggest-types";

async function resolveClientIp(): Promise<string | undefined> {
  try {
    const { requestClientIp } = await import("@/lib/auth/request-client-ip.server");
    return requestClientIp() ?? undefined;
  } catch {
    return undefined;
  }
}

async function enforceAiSearchQuota(userId: string, kind: AiSearchKind): Promise<void> {
  const ip = await resolveClientIp();
  const cost = aiSearchCost(kind);
  consumeAiSearchQuota({ userId, ip, cost });
  console.info("[ai-search] metered", { kind, cost, userId, ip: ip ? "yes" : "no" });
}

export const aiStatus = createServerFn({ method: "GET" }).handler(async () => {
  return { available: aiAvailable() };
});

export const suggestPieces = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { imageDataUrl: string; search: SuggestSearchConfig }) => input)
  .handler(async ({ data, context }) => {
    return withSpan(
      "looktag.search.suggest",
      async (span) => {
        const userId = requireAiSearchUserId(context.userId);
        await enforceAiSearchQuota(userId, "suggestPieces");
        span.setAttribute("looktag.search.engine", data.search.engine);
        span.setAttribute("looktag.search.country", (data.search.country || "DE").toUpperCase());
        span.setAttribute("looktag.search.user", userId);
        const apiKey = readAiApiKey();
        const search = withServerSearchConfig(data.search);
        if (!apiKey) return { ok: false as const, error: COPY.findUnavailable };
        const shops = data.search.retailers.filter((shop) => shop.domains.length > 0);
        if (shops.length === 0) {
          return { ok: false as const, error: COPY.shopsNotReady };
        }
        const image = clampImageDataUrl(data.imageDataUrl);
        if (!image) {
          console.warn("[ai-search] rejected imageDataUrl", {
            userId,
            length: data.imageDataUrl?.length ?? 0,
          });
          return { ok: false as const, error: COPY.photoTooLargeSearch };
        }

        const vision = await readLookPhoto(apiKey, image, search.country);
        if (!vision.ok) return vision;

        const pieces: SuggestedPiece[] = [];
        for (const item of vision.items.slice(0, 3)) {
          let offers: SuggestedPiece["offers"] = [];
          for (const query of pieceSearchQueries(item, search.country)) {
            offers = await searchOffers(apiKey, query, search, shops);
            if (offers.length > 0) break;
          }
          pieces.push({
            name: item.name,
            brand: item.brand,
            x: clampPercent(item.x),
            y: clampPercent(item.y),
            offers,
          });
        }
        span.setAttribute("looktag.search.pieces", pieces.length);
        span.setAttribute(
          "looktag.search.offers",
          pieces.reduce((sum, piece) => sum + piece.offers.length, 0),
        );
        span.setAttribute(
          "looktag.search.thumbs",
          pieces.reduce((sum, piece) => sum + piece.offers.filter((offer) => offer.imageUrl).length, 0),
        );
        return { ok: true as const, engine: search.engine, pieces };
      },
    );
  });

export const suggestShops = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { query: string; search: SuggestSearchConfig }) => input)
  .handler(async ({ data, context }) => {
    return withSpan(
      "looktag.search.shops",
      async (span) => {
        const userId = requireAiSearchUserId(context.userId);
        await enforceAiSearchQuota(userId, "suggestShops");
        span.setAttribute("looktag.search.engine", data.search.engine);
        span.setAttribute("looktag.search.country", (data.search.country || "DE").toUpperCase());
        span.setAttribute("looktag.search.user", userId);
        const apiKey = readAiApiKey();
        const search = withServerSearchConfig(data.search);
        const shops = data.search.retailers.filter((shop) => shop.domains.length > 0);
        if (shops.length === 0) {
          return { ok: false as const, error: COPY.shopsNotReady };
        }
        const query = data.query.trim();
        if (query.length < 2) return { ok: false as const, error: COPY.namePiece };
        if (search.engine === "xai" && !apiKey) {
          return { ok: false as const, error: COPY.findUnavailable };
        }
        if (search.engine === "brave" && !search.braveApiKey.trim()) {
          return { ok: false as const, error: COPY.searchUnavailable };
        }
        if (search.engine === "google" && (!search.googleApiKey.trim() || !search.googleCx.trim())) {
          return { ok: false as const, error: COPY.searchUnavailable };
        }
        const offers = await searchOffers(apiKey ?? "", query, search, shops);
        span.setAttribute("looktag.search.offers", offers.length);
        span.setAttribute("looktag.search.thumbs", offers.filter((offer) => offer.imageUrl).length);
        if (offers.length === 0) {
          return { ok: false as const, error: COPY.noItemPages };
        }
        return { ok: true as const, offers };
      },
    );
  });

export const searchPin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    (input: {
      imageDataUrl?: string;
      x: number;
      y: number;
      hint: string;
      search: SuggestSearchConfig;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    return withSpan(
      "looktag.search.pin",
      async (span) => {
        const userId = requireAiSearchUserId(context.userId);
        await enforceAiSearchQuota(userId, "searchPin");
        span.setAttribute("looktag.search.engine", data.search.engine);
        span.setAttribute("looktag.search.country", (data.search.country || "DE").toUpperCase());
        span.setAttribute("looktag.search.user", userId);
        const apiKey = readAiApiKey();
        const search = withServerSearchConfig(data.search);
        const shops = data.search.retailers.filter((shop) => shop.domains.length > 0);
        if (shops.length === 0) {
          return { ok: false as const, error: COPY.shopsNotReady };
        }
        const image = data.imageDataUrl ? clampImageDataUrl(data.imageDataUrl) : null;
        if (data.imageDataUrl && !image) {
          console.warn("[ai-search] rejected imageDataUrl", {
            userId,
            length: data.imageDataUrl.length,
          });
        }
        const hint = data.hint.trim();
        let name = hint;
        let brand = "";
        let query = hint;
        const named = hint.length >= 2;

        if (!named && apiKey && image) {
          const identified = await identifyPin(apiKey, image, data.x, data.y, hint);
          if (identified.ok) {
            name = identified.item.name || name;
            brand = identified.item.brand;
            query = identified.item.searchQuery || [brand, name].filter(Boolean).join(" ");
          } else {
            return identified;
          }
        } else if (!named) {
          return {
            ok: false as const,
            error: COPY.namePiece,
          };
        }

        if (query.trim().length < 2) {
          return { ok: false as const, error: COPY.pinUnknown };
        }

        const offers = await searchOffers(apiKey ?? "", query, search, shops);
        span.setAttribute("looktag.search.offers", offers.length);
        span.setAttribute("looktag.search.thumbs", offers.filter((offer) => offer.imageUrl).length);
        if (offers.length === 0) {
          return {
            ok: false as const,
            error: "No item pages in those shops. Try a more specific name, or paste the page you wore.",
          };
        }
        return { ok: true as const, name, brand, query, offers };
      },
    );
  });
