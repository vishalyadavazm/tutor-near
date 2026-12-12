"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { getAccountSnapshot, parseAccountProfile } from "@/utils/account";
import {
  getAuthSessionIdSnapshot,
  getIsAuthenticatedSnapshot,
  getRole,
  subscribeToRoleChanges,
} from "@/utils/auth";
import mentorService from "@/services/mentor.service";
import studentService from "@/services/student.service";
import { getInitials } from "@/utils/teacherDisplay";

interface AccountDisplay {
  name: string;
  email: string;
  photo: string | null;
}
interface AccountContextValue extends AccountDisplay {
  authenticated: boolean;
  initials: string;
  profileHref: string;
  dashboardHref: string;
}
const Context = createContext<AccountContextValue | null>(null);

function sessionSnapshot() {
  return getIsAuthenticatedSnapshot()
    ? JSON.stringify([getAuthSessionIdSnapshot(), getRole(), getAccountSnapshot()])
    : "";
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const session = useSyncExternalStore(
    subscribeToRoleChanges,
    sessionSnapshot,
    () => "",
  );
  const [result, setResult] = useState<{
    session: string;
    display: AccountDisplay;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  const parts = session ? JSON.parse(session) : [];
  const role: string | null = parts[1] ?? null;
  const stored = parseAccountProfile(parts[2] ?? null);

  useEffect(() => {
    const refresh = () => setRevision((value) => value + 1);
    window.addEventListener("account-profile-updated", refresh);
    return () => window.removeEventListener("account-profile-updated", refresh);
  }, []);

  useEffect(() => {
    if (!session || !role) return;
    let cancelled = false;
    async function load() {
      try {
        const account =
          role === "student" || role === "parent"
            ? await studentService.getMyProfile()
            : await mentorService.getMyProfile();
        const user = account.profile?.user ?? account.basicUser;
        if (!cancelled && user) {
          setResult({
            session,
            display: {
              name:
                [user.first_name, user.last_name].filter(Boolean).join(" ").trim() ||
                ("name" in user ? user.name || "" : ""),
              email: user.email || "",
              photo: account.profile?.profile_pic ?? null,
            },
          });
        }
      } catch {
        // Account display must not block the page; sign-in details remain available.
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [session, role, revision]);

  const display = result?.session === session ? result.display : null;
  const roleLabel = role === "teacher" ? "Teacher" : role === "staff" ? "Staff" : role === "admin" ? "Administrator" : "Student";
  const name = display?.name || stored?.name || display?.email || stored?.email || roleLabel;
  const administration = role === "admin" || role === "staff";
  return (
    <Context.Provider
      value={{
        authenticated: !!session,
        name,
        email: display?.email || stored?.email || "",
        photo: display?.photo ?? null,
        initials: getInitials(name),
        profileHref: administration ? "/admin/profile" : "/profile",
        dashboardHref: administration ? "/admin/dashboard" : role === "teacher" ? "/dashboard" : "/student",
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useAccountDisplay() {
  const value = useContext(Context);
  if (!value) throw new Error("AccountProvider is missing.");
  return value;
}
