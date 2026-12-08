import api, { logoutSession } from "@/lib/axios";
import { queueNotification } from "@/lib/notifications";
import axios from "axios";
import { API } from "@/constants/api";
import { replaceAuthenticatedSession, clearAuth, getRole } from "@/utils/auth";
import { accountProfileFromResponse } from "@/utils/account";
import { normalizeSessionRole } from "@/lib/auth-session";

export interface LoginRequest {
  email: string;
  password: string;
  user_role?: "admin" | "staff";
}

export interface RegisterRequest {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  password: string;
  role: string;
  profile_type: string;
}

export interface LoginResponse {
  token?: string;
  access?: string;
  auth_token?: string;
  role?: string;
  profile_type?: string;
  user_type?: string;
  data?: {
    token?: string;
    access?: string;
    auth_token?: string;
    role?: string;
    profile_type?: string;
    user_type?: string;
  };
}

export function extractRole(data: LoginResponse): string | null {
  const raw =
    data.profile_type ||
    data.data?.profile_type ||
    data.role ||
    data.data?.role ||
    data.user_type ||
    data.data?.user_type ||
    null;
  return normalizeSessionRole(raw);
}

class AuthService {
  private logoutRequest: Promise<void> | null = null;
  private extractToken(data: LoginResponse): string | undefined {
    return (
      data.token ||
      data.access ||
      data.auth_token ||
      data.data?.token ||
      data.data?.access ||
      data.data?.auth_token
    );
  }

  private saveLogin(data: LoginResponse, email: string): void {
    replaceAuthenticatedSession({
      token: this.extractToken(data),
      role: extractRole(data),
      account: accountProfileFromResponse(data, email),
    });
  }

  async login(data: LoginRequest): Promise<LoginResponse> {
    return this.passwordLogin(API.LOGIN, data);
  }

  async adminLogin(
    data: Pick<LoginRequest, "email" | "password">,
  ): Promise<LoginResponse> {
    return this.passwordLogin(API.ADMIN_LOGIN, data);
  }

  private async passwordLogin(
    endpoint: string,
    data: LoginRequest,
  ): Promise<LoginResponse> {
    try {
      const res = await api.post<LoginResponse>(endpoint, data, {
        headers: { Authorization: false },
      });
      this.saveLogin(res.data, data.email);
      return res.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          error.response?.data?.detail ||
            error.response?.data?.message ||
            error.response?.data?.error ||
            "Login failed.",
        );
      }

      throw new Error("Something went wrong.");
    }
  }

  async sendRegisterOTP(data: RegisterRequest) {
    try {
      const res = await api.post(API.REGISTER_OTP, data);
      return res.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          error.response?.data?.error ||
            error.response?.data?.detail ||
            error.response?.data?.message ||
            "Unable to send OTP.",
        );
      }

      throw new Error("Something went wrong.");
    }
  }

  async registerUser(data: RegisterRequest & { otp: string }) {
    try {
      const res = await api.post(API.REGISTER, data);
      return res.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          error.response?.data?.error ||
            error.response?.data?.detail ||
            error.response?.data?.message ||
            "Registration failed.",
        );
      }

      throw new Error("Something went wrong.");
    }
  }

  sendLoginOTP(email: string) {
    return api.post(API.LOGIN_OTP, { email });
  }

  verifyLoginOTP(email: string, otp: string) {
    return api.post(API.VERIFY_LOGIN_OTP, {
      email,
      otp,
    });
  }

  async sendResetPasswordOTP(email: string) {
    try {
      const res = await api.post(API.RESET_PASSWORD, { email });
      return res.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          error.response?.data?.error ||
            error.response?.data?.detail ||
            error.response?.data?.message ||
            "Unable to send OTP.",
        );
      }

      throw new Error("Something went wrong.");
    }
  }

  async verifyResetPassword(
    email: string,
    otp: string,
    password: string,
    confirmPassword: string,
  ) {
    try {
      const res = await api.post(API.VERIFY_RESET_PASSWORD, {
        email,
        otp,
        password,
        confirm_password: confirmPassword,
      });
      return res.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new Error(
          error.response?.data?.error ||
            error.response?.data?.detail ||
            error.response?.data?.message ||
            "Unable to reset password.",
        );
      }

      throw new Error("Something went wrong.");
    }
  }

  logout() {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("logout-confirmation-requested"));
    }
  }

  confirmLogout(): Promise<void> {
    if (this.logoutRequest) return this.logoutRequest;
    const role = getRole();
    const isAdministration =
      role === "admin" ||
      role === "staff" ||
      /^\/admin(?:\/|$)/.test(window.location.pathname);
    this.logoutRequest = (async () => {
      await logoutSession();
      clearAuth();
      queueNotification(
        "success",
        "You’ve been logged out successfully.",
        "auth-logout",
      );
      window.location.replace(isAdministration ? "/admin" : "/login");
    })().finally(() => {
      this.logoutRequest = null;
    });
    return this.logoutRequest;
  }
  sendEmailOTP(email: string) {
    return api.post(API.EMAIL_SEND_OTP, {
      email,
    });
  }

  async verifyEmailOTP(email: string, otp: string) {
    const res = await api.post<LoginResponse>(
      API.VERIFY_EMAIL_OTP,
      {
        email,
        otp,
      },
      { headers: { Authorization: false } },
    );
    this.saveLogin(res.data, email);
    return res;
  }
}

export default new AuthService();
