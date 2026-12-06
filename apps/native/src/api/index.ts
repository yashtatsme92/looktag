import { API_URL } from "../config";
import { sessionToken } from "../auth/session-token";
import { createApiClient } from "./client";

export const api = createApiClient({
  baseUrl: API_URL,
  tokenStore: sessionToken,
});
