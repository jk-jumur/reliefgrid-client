"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { authFetch } from "@/lib/api";

export type UserRole =
  | "system_admin"
  | "emergency_coordinator"
  | "relief_organization"
  | "volunteer"
  | "shelter_manager"
  | "citizen";

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  name?: string;
  phone?: string;
  organizationId?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

interface TokenResponse {
  token?: string;
}

const roleSet = new Set<UserRole>([
  "system_admin",
  "emergency_coordinator",
  "relief_organization",
  "volunteer",
  "shelter_manager",
  "citizen",
]);

const AuthContext = createContext<AuthContextValue | null>(null);

function decodeUser(token: string): AuthUser {
  const payloadPart = token.split(".")[1];
  if (!payloadPart) throw new Error("The access token is malformed.");

  const normalized = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
  const decoded = JSON.parse(
    atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")),
  ) as Record<string, unknown>;

  if (
    typeof decoded.id !== "string" ||
    typeof decoded.email !== "string" ||
    typeof decoded.role !== "string" ||
    !roleSet.has(decoded.role as UserRole)
  ) {
    throw new Error("The access token does not contain a valid account.");
  }

  return {
    id: decoded.id,
    email: decoded.email,
    role: decoded.role as UserRole,
    ...(typeof decoded.name === "string" ? { name: decoded.name } : {}),
    ...(typeof decoded.phone === "string" ? { phone: decoded.phone } : {}),
    ...(typeof decoded.organizationId === "string" ||
    decoded.organizationId === null
      ? { organizationId: decoded.organizationId }
      : {}),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const result = await authFetch<TokenResponse>("token");
    if (!result.token) throw new Error("The authentication server returned no token.");
    const nextUser = decodeUser(result.token);
    setToken(result.token);
    setUser(nextUser);
  }, []);

  useEffect(() => {
    let active = true;
    void authFetch<TokenResponse>("token")
      .then((result) => {
        if (!active || !result.token) return;
        setToken(result.token);
        setUser(decodeUser(result.token));
      })
      .catch(() => {
        if (!active) return;
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => {
      await authFetch("sign-in/email", {
        method: "POST",
        body: JSON.stringify({ email, password, rememberMe: true }),
      });
      await refreshSession();
    },
    [refreshSession],
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      await authFetch("sign-up/email", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      await refreshSession();
    },
    [refreshSession],
  );

  const signOut = useCallback(async () => {
    await authFetch("sign-out", { method: "POST" });
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, token, isLoading, signIn, signUp, signOut, refreshSession }),
    [user, token, isLoading, signIn, signUp, signOut, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
