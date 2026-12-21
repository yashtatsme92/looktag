export type AiProviderName = "xai" | "gemini" | "stub";

export type VisionResult =
  | { ok: true; text: string; citations: string[] }
  | { ok: false; error: string };

export type ProductSearchRequest = {
  apiKey: string;
  model: string;
  prompt: string;
  domains: string[];
  signal?: AbortSignal;
};

export type ProductSearchOutcome = {
  response: Response | null;
  status?: number;
  timedOut?: boolean;
  error?: unknown;
};

export interface AiProvider {
  describeImage(apiKey: string, body: Record<string, unknown>): Promise<VisionResult>;
  searchProducts(input: ProductSearchRequest): Promise<Response | null>;
}
