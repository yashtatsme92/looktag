import type { SearchEngineId } from "@/lib/looks/catalog";

export type CatalogShop = {
  id: string;
  name: string;
  domains: string[];
};

export type BraveSearchMode = "max-recall" | "quota";

export type SuggestSearchConfig = {
  engine: SearchEngineId;
  country: string;
  braveApiKey: string;
  googleApiKey: string;
  googleCx: string;
  retailers: CatalogShop[];
  /** Client hint from settings. `BRAVE_SEARCH_MODE` still wins on the server. */
  braveSearchMode?: BraveSearchMode;
};

export type SuggestedOffer = {
  url: string;
  price: string;
  currency: string;
  retailerId: string;
  title: string;
  imageUrl?: string;
};

export type SuggestedPiece = {
  name: string;
  brand: string;
  x: number;
  y: number;
  offers: SuggestedOffer[];
};
