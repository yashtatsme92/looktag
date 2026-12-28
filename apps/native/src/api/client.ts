import {
  createLookRequestSchema,
  deleteLookResponseSchema,
  deleteMeResponseSchema,
  deleteSaveResponseSchema,
  deleteHouseFollowResponseSchema,
  echoResponseSchema,
  getHouseResponseSchema,
  getLookResponseSchema,
  listFollowsResponseSchema,
  listHousesResponseSchema,
  listLooksResponseSchema,
  listSavesResponseSchema,
  lookIdSchema,
  lookResponseSchema,
  meResponseSchema,
  putHouseFollowResponseSchema,
  putSaveResponseSchema,
  setUsernameResponseSchema,
  uploadLookImageRequestSchema,
} from "@looktag/shared";
import type { z } from "zod";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export type TokenStore = {
  get(): Promise<string | null>;
  set(token: string | null): Promise<void>;
};

export type ApiClientOptions = {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  tokenStore: TokenStore;
};

function errorMessage(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
    return body.error;
  }
  return fallback;
}

export function createApiClient(options: ApiClientOptions) {
  const baseUrl = options.baseUrl.replace(/\/$/, "");
  const fetchImpl = options.fetchImpl ?? fetch;

  async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers);
    if (!headers.has("accept")) headers.set("accept", "application/json");
    const token = await options.tokenStore.get();
    if (token) headers.set("authorization", `Bearer ${token}`);

    const response = await fetchImpl(`${baseUrl}${path}`, { ...init, headers });
    if (response.status === 401) {
      await options.tokenStore.set(null);
      throw new ApiError(401, "Unauthorized");
    }

    const text = await response.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text) as unknown;
      } catch {
        body = null;
      }
    }

    if (!response.ok) {
      throw new ApiError(response.status, errorMessage(body, response.statusText || "Request failed"));
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ApiError(response.status, "Unexpected response");
    return parsed.data;
  }

  return {
    listLooks: () => request("/api/v1/looks", listLooksResponseSchema),
    getLook: (id: string) => request(`/api/v1/looks/${encodeURIComponent(id)}`, getLookResponseSchema),
    getEcho: (id: string) => request(`/api/v1/looks/${encodeURIComponent(id)}/echo`, echoResponseSchema),
    /** Create a look. Photo bytes can be a data URL; the image route replaces them. */
    createLook: (input: z.input<typeof createLookRequestSchema>) => {
      const body = createLookRequestSchema.parse(input);
      return request("/api/v1/looks", lookResponseSchema, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    },
    /** Replace the photo on a look the caller owns. */
    uploadLookImage: (id: string, input: z.input<typeof uploadLookImageRequestSchema>) => {
      const lookId = lookIdSchema.parse(id);
      const body = uploadLookImageRequestSchema.parse(input);
      return request(`/api/v1/looks/${encodeURIComponent(lookId)}/image`, lookResponseSchema, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    },
    /** Delete a look the caller owns. */
    deleteLook: (id: string) => {
      const lookId = lookIdSchema.parse(id);
      return request(`/api/v1/looks/${encodeURIComponent(lookId)}`, deleteLookResponseSchema, { method: "DELETE" });
    },
    listHouses: () => request("/api/v1/houses", listHousesResponseSchema),
    getHouse: (id: string) => request(`/api/v1/houses/${encodeURIComponent(id)}`, getHouseResponseSchema),
    me: () => request("/api/v1/me", meResponseSchema),
    listSaves: () => request("/api/v1/me/saves", listSavesResponseSchema),
    listFollows: () => request("/api/v1/me/follows", listFollowsResponseSchema),
    followHouse: (id: string) =>
      request(`/api/v1/me/follows/houses/${encodeURIComponent(id)}`, putHouseFollowResponseSchema, {
        method: "PUT",
      }),
    unfollowHouse: (id: string) =>
      request(`/api/v1/me/follows/houses/${encodeURIComponent(id)}`, deleteHouseFollowResponseSchema, {
        method: "DELETE",
      }),
    saveLook: (id: string) =>
      request(`/api/v1/me/saves/${encodeURIComponent(id)}`, putSaveResponseSchema, { method: "PUT" }),
    unsaveLook: (id: string) =>
      request(`/api/v1/me/saves/${encodeURIComponent(id)}`, deleteSaveResponseSchema, { method: "DELETE" }),
    /** One-time pick-a-username step for a brand-new account. */
    setUsername: (username: string) =>
      request("/api/v1/me/username", setUsernameResponseSchema, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username }),
      }),
    /** Permanently delete the signed-in account. */
    deleteAccount: () => request("/api/v1/me", deleteMeResponseSchema, { method: "DELETE" }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
