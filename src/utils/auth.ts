import { ACCOUNT_PROFILE_KEY, type AccountProfile } from "@/utils/account";

/** Replace the previous identity before notifying session subscribers. */
export const replaceAuthenticatedSession = ({ token, role, account }: {
    token?: string;
    role: string | null;
    account: AccountProfile;
}) => {
    if (token) localStorage.setItem("authToken", token);
    else localStorage.removeItem("authToken");
    if (role) localStorage.setItem("userRole", role);
    else localStorage.removeItem("userRole");
    localStorage.setItem(ACCOUNT_PROFILE_KEY, JSON.stringify(account));
    localStorage.setItem("authSession", "true");
    localStorage.setItem("authSessionId", globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
    window.dispatchEvent(new Event("auth-state-change"));
};

export const getAuthSessionIdSnapshot = () =>
    typeof window === "undefined" ? null : localStorage.getItem("authSessionId");

export const saveToken = (token: string) => {
    localStorage.setItem("authToken", token);
    if (typeof window !== "undefined") window.dispatchEvent(new Event("auth-state-change"));
};

export const getToken = () => {
    return localStorage.getItem("authToken");
};

export const saveAuthenticatedSession = () => {
    localStorage.setItem("authSession", "true");
    if (typeof window !== "undefined") window.dispatchEvent(new Event("auth-state-change"));
};

export const removeToken = () => {
    localStorage.removeItem("authToken");
    if (typeof window !== "undefined") window.dispatchEvent(new Event("auth-state-change"));
};

export const saveRole = (role: string) => {
    localStorage.setItem("userRole", role.toLowerCase());
    if (typeof window !== "undefined") window.dispatchEvent(new Event("auth-state-change"));
};

export const getRole = (): string | null => {
    return localStorage.getItem("userRole");
};

export const subscribeToRoleChanges = (onChange: () => void) => {
    if (typeof window === "undefined") return () => {};
    window.addEventListener("storage", onChange);
    window.addEventListener("auth-state-change", onChange);
    return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener("auth-state-change", onChange);
    };
};

export const getIsTeacherSnapshot = () =>
    typeof window !== "undefined" && getRole() === "teacher";

export const getIsAuthenticatedSnapshot = () =>
    typeof window !== "undefined" &&
    (!!getToken() || localStorage.getItem("authSession") === "true");

export const clearAuth = () => {
    localStorage.removeItem(ACCOUNT_PROFILE_KEY);
    localStorage.removeItem("authToken");
    localStorage.removeItem("authSession");
    localStorage.removeItem("authSessionId");
    localStorage.removeItem("userRole");
    if (typeof window !== "undefined") window.dispatchEvent(new Event("auth-state-change"));
};

export const removeRole = () => {
    localStorage.removeItem("userRole");
    if (typeof window !== "undefined") window.dispatchEvent(new Event("auth-state-change"));
};

export const redirectByRole = (router: { push: (path: string) => void }) => {
    const role = getRole();
    const next = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("next") : null;
    // Continue only to explicitly allowed catalog and teacher routes.
    if (role !== "admin" && role !== "staff" && next && (next === "/test-series" || /^\/(?:student(?:\?|$)|teacher\/\d+(?:\?|$))/.test(next))) {
        router.push(next);
        return;
    }
    if (role === "teacher") {
        router.push("/dashboard");
    } else if (role === "admin" || role === "staff") {
        router.push("/admin/dashboard");
    } else {
        router.push("/student");
    }
};
