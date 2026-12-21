import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api";
import { authClient } from "./auth-client";
import { sessionToken } from "./session-token";

type SessionValue = {
  ready: boolean;
  email: string | null;
  signedIn: boolean;
  /** Brand-new account that must pick a username before the rest of the app. */
  needsUsername: boolean;
  username: string | null;
  chooseUsername: (username: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

type Me = { email: string | null; username: string | null; needsUsername: boolean };
const SIGNED_OUT: Me = { email: null, username: null, needsUsername: false };

async function loadMe(): Promise<Me> {
  const token = await sessionToken.get();
  if (!token) return SIGNED_OUT;
  try {
    const me = await api.me();
    return { email: me.user.email, username: me.username ?? null, needsUsername: me.needsUsername === true };
  } catch {
    return SIGNED_OUT;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me>(SIGNED_OUT);
  const email = me.email;

  const refresh = useCallback(async () => {
    setMe(await loadMe());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next = await loadMe();
      if (!cancelled) {
        setMe(next);
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(
    async (address: string, password: string) => {
      const result = await authClient.signIn.email({
        email: address.trim(),
        password,
      });
      if (result.error) {
        throw new Error(result.error.message || "Sign in failed");
      }
      const issued = result.data && "token" in result.data ? result.data.token : null;
      if (typeof issued === "string" && issued) await sessionToken.set(issued);
      if (!(await sessionToken.get())) {
        throw new Error("Sign in did not return a session");
      }
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    try {
      await authClient.signOut();
    } catch {
      // Still drop the local token.
    }
    await sessionToken.set(null);
    setMe(SIGNED_OUT);
  }, []);

  const deleteAccount = useCallback(async () => {
    await api.deleteAccount();
    try {
      await authClient.signOut();
    } catch {
      // The account is already gone; still drop the local session.
    }
    await sessionToken.set(null);
    setMe(SIGNED_OUT);
  }, []);

  const chooseUsername = useCallback(async (username: string) => {
    const saved = await api.setUsername(username.trim().toLowerCase());
    setMe((current) => ({ ...current, username: saved.username, needsUsername: false }));
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      ready,
      email,
      signedIn: Boolean(email) || Boolean(sessionToken.peek()),
      needsUsername: me.needsUsername,
      username: me.username,
      chooseUsername,
      signIn,
      signOut,
      deleteAccount,
    }),
    [email, me.needsUsername, me.username, ready, signIn, signOut, chooseUsername, deleteAccount],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
