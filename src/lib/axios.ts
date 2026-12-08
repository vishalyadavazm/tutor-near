import axios, { type InternalAxiosRequestConfig } from "axios";
import { clearAuth, getIsAuthenticatedSnapshot } from "@/utils/auth";
import { notifyError, queueNotification } from "@/lib/notifications";
import { getApiErrorMessage } from "@/lib/api-error";
import { API } from "@/constants/api";

const options = {
  baseURL: process.env.NEXT_PUBLIC_API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000, // 30 seconds
  withCredentials: true,
};
const api = axios.create(options);
// Cookie rotation must not pass through the interceptor that triggers it.
const sessionApi = axios.create(options);
let refreshRequest: Promise<void> | null = null;
let logoutRequest: Promise<void> | null = null;
let refreshVersion = 0;

type SessionConfig = InternalAxiosRequestConfig & {
  sessionKey?: string;
  refreshVersion?: number;
  retriedAfterRefresh?: boolean;
};

function sessionKey(): string {
  return getIsAuthenticatedSnapshot()
    ? JSON.stringify([
        localStorage.getItem("authSessionId"),
        localStorage.getItem("userRole"),
      ])
    : "";
}

function authEndpoint(config: InternalAxiosRequestConfig): boolean {
  const path = (config.url ?? "").split("?")[0].replace(/\/+$/, "");
  return /\/auth\/(?:passwordlogin|adminpasswordlogin|loginotp|verifyloginotp|registernewuser|registersendotp|resetpassword|verifyresetpassword|emailsendotp|verifyemailotp|refreshtoken|logout)$/.test(
    path,
  );
}

function refreshSession(key: string): Promise<void> {
  if (refreshRequest) return refreshRequest;
  refreshRequest = (async () => {
    await sessionApi.post(API.REFRESH_TOKEN, undefined, {
      headers: { Authorization: false },
    });
    if (key === sessionKey()) {
      // The new HttpOnly access cookie replaces any legacy bearer credential.
      localStorage.removeItem("authToken");
      refreshVersion += 1;
    }
  })().finally(() => {
    refreshRequest = null;
  });
  return refreshRequest;
}

/** Finish any active rotation before revoking its replacement refresh cookie. */
export function logoutSession(): Promise<void> {
  if (logoutRequest) return logoutRequest;
  logoutRequest = (async () => {
    if (refreshRequest) await refreshRequest.catch(() => {});
    try {
      await sessionApi.post(API.LOGOUT, undefined, {
        headers: { Authorization: false },
      });
    } catch (error) {
      // An already expired/revoked session is also safe to clear locally.
      if (!axios.isAxiosError(error) || error.response?.status !== 401)
        throw error;
    }
  })().finally(() => {
    logoutRequest = null;
  });
  return logoutRequest;
}

// Request Interceptor
api.interceptors.request.use(
  (request) => {
    const config = request as SessionConfig;
    const prepare = () => {
      if (typeof window !== "undefined") {
        config.sessionKey ??= sessionKey();
        config.refreshVersion ??= refreshVersion;
        const token = localStorage.getItem("authToken");
        if (config.headers.Authorization !== false) {
          if (token) config.headers.Authorization = `Bearer ${token}`;
          else if (config.retriedAfterRefresh)
            delete config.headers.Authorization;
        }
      }
      return config;
    };
    // A late refresh must never overwrite cookies from a newer password/OTP login.
    if (refreshRequest && authEndpoint(config))
      return refreshRequest.catch(() => {}).then(prepare);
    return prepare();
  },
  (error) => Promise.reject(error),
);

function report(error: unknown): void {
  if (!axios.isAxiosError(error)) return;
  const message =
    getApiErrorMessage(error.response?.data) ||
    (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT"
      ? "The request timed out. Please try again."
      : !error.response
        ? "Unable to connect. Please check your connection and try again."
        : "The request failed. Please try again.");
  notifyError(message, "api-error:" + message);
}

function expireSession(): void {
  clearAuth();
  const pathname = window.location.pathname.replace(/\/+$/, "");
  const loginPath =
    pathname === "/admin" || pathname.startsWith("/admin/")
      ? "/admin"
      : "/login";
  if (pathname !== loginPath) {
    queueNotification(
      "error",
      "Your session has expired. Please sign in again.",
      "api-auth-error",
    );
    window.location.href = loginPath;
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (typeof window === "undefined" || axios.isCancel(error)) throw error;
    const config = error.config as SessionConfig | undefined;
    const protectedRequest =
      config && !authEndpoint(config) && !/\/open\//.test(config.url ?? "");
    // Responses belonging to a previous login must not change the current account.
    if (protectedRequest && config.sessionKey !== sessionKey()) throw error;
    if (error.response?.status === 401 && protectedRequest) {
      if (logoutRequest) throw error;
      if (config.sessionKey && !config.retriedAfterRefresh) {
        config.retriedAfterRefresh = true;
        try {
          // Late 401s from the old access token can reuse the completed rotation.
          if (config.refreshVersion === refreshVersion)
            await refreshSession(config.sessionKey);
        } catch (refreshError) {
          if (config.sessionKey !== sessionKey() || logoutRequest) throw error;
          if (
            axios.isAxiosError(refreshError) &&
            refreshError.response?.status === 401
          )
            expireSession();
          else report(refreshError); // Preserve the session on temporary/network failures.
          throw refreshError;
        }
        if (config.sessionKey !== sessionKey() || logoutRequest) throw error;
        return api.request(config);
      }
      expireSession();
      throw error;
    }
    report(error);
    throw error;
  },
);

export default api;
