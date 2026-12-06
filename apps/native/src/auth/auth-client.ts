import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { API_URL } from "../config";
import { sessionToken } from "./session-token";

const secureStore = {
  getItem(key: string): string | null {
    try {
      return SecureStore.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string) {
    try {
      SecureStore.setItem(key, value);
    } catch {
      return;
    }
  },
};

export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [
    expoClient({
      scheme: "looktag",
      storagePrefix: "looktag",
      storage: secureStore,
      cookiePrefix: ["better-auth", "__Host-grok-auth", "grok-auth"],
    }),
  ],
  fetchOptions: {
    onRequest(context) {
      const token = sessionToken.peek();
      if (token) context.headers.set("Authorization", `Bearer ${token}`);
    },
    onSuccess(context) {
      const token = context.response.headers.get("set-auth-token");
      if (token) void sessionToken.set(token);
    },
  },
});
