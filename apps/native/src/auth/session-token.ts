import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const KEY = "looktag.session_token";

let memory: string | null | undefined;

function readWeb(): string | null {
  if (typeof globalThis.localStorage === "undefined") return null;
  return globalThis.localStorage.getItem(KEY);
}

function writeWeb(value: string | null): void {
  if (typeof globalThis.localStorage === "undefined") return;
  if (value) globalThis.localStorage.setItem(KEY, value);
  else globalThis.localStorage.removeItem(KEY);
}

/** Session bearer token. Native builds keep it in expo-secure-store. */
export const sessionToken = {
  peek(): string | null {
    if (memory !== undefined) return memory;
    try {
      memory = Platform.OS === "web" ? readWeb() : SecureStore.getItem(KEY);
    } catch {
      memory = null;
    }
    return memory;
  },

  async get(): Promise<string | null> {
    if (memory !== undefined) return memory;
    try {
      memory = Platform.OS === "web" ? readWeb() : await SecureStore.getItemAsync(KEY);
    } catch {
      memory = null;
    }
    return memory;
  },

  async set(value: string | null): Promise<void> {
    memory = value;
    try {
      if (Platform.OS === "web") {
        writeWeb(value);
        return;
      }
      if (value) await SecureStore.setItemAsync(KEY, value);
      else await SecureStore.deleteItemAsync(KEY);
    } catch {
      // The in-memory copy still applies for this process.
    }
  },
};
