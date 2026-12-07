"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { getMyPermissions } from "@/services/permission.service";
import { permissionSessionMismatch } from "@/lib/auth-session";
import {
  permitted,
  type MyPermissions,
  type PermissionAction,
  type TestModule,
} from "@/lib/test-series";
import {
  getIsAuthenticatedSnapshot,
  getAuthSessionIdSnapshot,
  clearAuth,
  getRole,
  getToken,
  subscribeToRoleChanges,
} from "@/utils/auth";
import { getAccountSnapshot, parseAccountProfile } from "@/utils/account";

type Access = {
  account: MyPermissions | null;
  email: string;
  loading: boolean;
  error: string;
  sessionMismatch: boolean;
  signInAgain: () => void;
  refresh: () => void;
  can: (module: TestModule, action: PermissionAction) => boolean;
};
const Context = createContext<Access | null>(null);

function sessionSnapshot() {
  if (!getIsAuthenticatedSnapshot()) return "";
  return JSON.stringify([
    getRole(),
    getToken(),
    getAccountSnapshot(),
    getAuthSessionIdSnapshot(),
  ]);
}

export function PermissionsProvider({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(
    subscribeToRoleChanges,
    sessionSnapshot,
    () => "",
  );
  const [result, setResult] = useState<{
    session: string;
    account: MyPermissions | null;
    error: string;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    let running = false;
    async function load() {
      if (running) return;
      running = true;
      try {
        const account = await getMyPermissions(session);
        if (!cancelled) setResult({ session, account, error: "" });
      } catch {
        if (!cancelled)
          setResult({
            session,
            account: null,
            error: "Unable to load your permissions. Please retry.",
          });
      } finally {
        running = false;
      }
    }
    void load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30000);
    window.addEventListener("focus", load);
    window.addEventListener("permissions-updated", load);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", load);
      window.removeEventListener("permissions-updated", load);
    };
  }, [session, revision]);
  const current = session && result?.session === session ? result : null;
  const storedRole: string | null = session ? JSON.parse(session)[0] : null;
  const sessionMismatch =
    !!current?.account &&
    permissionSessionMismatch(current.account, storedRole);
  const account = sessionMismatch ? null : (current?.account ?? null);
  const email = session
    ? (parseAccountProfile(JSON.parse(session)[2])?.email ?? "")
    : "";
  return (
    <Context.Provider
      value={{
        account,
        email,
        loading: !!session && !current,
        error: sessionMismatch
          ? `Your current session does not match this account. The API identifies you as ${current?.account?.is_admin ? "Admin" : current?.account?.profile_type || "an unknown account type"}. Sign in again to continue.`
          : (current?.error ?? ""),
        sessionMismatch,
        signInAgain: () => {
          clearAuth();
          window.location.replace(
            storedRole === "admin" || storedRole === "staff"
              ? "/admin"
              : "/login",
          );
        },
        refresh,
        can: (module, action) => permitted(account, module, action),
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function usePermissions(): Access {
  const access = useContext(Context);
  if (!access) throw new Error("PermissionsProvider is missing.");
  return access;
}

export function PermissionError() {
  const access = usePermissions();
  if (!access.error) return null;
  return (
    <div
      role="alert"
      className="col-span-full rounded-xl border border-orange-200 bg-orange-50 p-5 text-sm text-brand-navy"
    >
      <p>{access.error}</p>
      <button
        type="button"
        onClick={access.sessionMismatch ? access.signInAgain : access.refresh}
        className="mt-3 rounded-lg bg-brand-orange px-4 py-2 font-semibold text-white hover:opacity-90"
      >
        {access.sessionMismatch ? "Sign in again" : "Try again"}
      </button>
    </div>
  );
}

export function ModuleGate({
  module,
  action,
  adminOnly = false,
  children,
}: {
  module?: TestModule;
  action?: PermissionAction;
  adminOnly?: boolean;
  children: ReactNode;
}) {
  const access = usePermissions();
  if (access.loading)
    return (
      <p role="status" className="p-8 text-sm text-gray-500">
        Checking access…
      </p>
    );
  if (access.error) return <PermissionError />;
  if (
    !access.account ||
    (adminOnly
      ? !access.account.is_admin
      : module &&
        (action
          ? !access.can(module, action)
          : !access.can(module, "read") && !access.can(module, "create")))
  )
    return (
      <p
        role="status"
        className="rounded-xl border border-gray-200 bg-white p-6 text-sm text-gray-600"
      >
        You don’t have access to this module. Contact your administrator.
      </p>
    );
  return children;
}
