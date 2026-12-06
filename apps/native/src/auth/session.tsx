import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api";
import { authClient } from "./auth-client";
import { sessionToken } from "./session-token";

type SessionValue = {
  ready: boolean;
  email: string | null;
  signedIn: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionValue | null>(null);

async function loadEmail(): Promise<string | null> {
  const token = await sessionToken.get();
  if (!token) return null;
  try {
    const me = await api.me();
    return me.user.email;
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const next = await loadEmail();
    setEmail(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const next = await loadEmail();
      if (!cancelled) {
        setEmail(next);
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
    setEmail(null);
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      ready,
      email,
      signedIn: Boolean(email) || Boolean(sessionToken.peek()),
      signIn,
      signOut,
    }),
    [email, ready, signIn, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}
