import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import axios from "axios";
import { API } from "../src/constants/api.ts";

const compile = (path) =>
  ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const flush = () => new Promise((resolve) => setImmediate(resolve));

function sessionHarness(handle, { role = "student", token } = {}) {
  const storage = new Map([
    ["authSession", "true"],
    ["authSessionId", "session-1"],
    ["userRole", role],
  ]);
  if (token) storage.set("authToken", token);
  const localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    removeItem: (key) => storage.delete(key),
  };
  const notices = [];
  const calls = [];
  let cleared = 0;
  const location = {
    pathname: role === "admin" ? "/admin/dashboard" : "/student",
    href: "",
    replace(value) {
      this.href = value;
    },
  };
  const auth = {
    getIsAuthenticatedSnapshot: () =>
      storage.has("authSession") || storage.has("authToken"),
    getRole: () => storage.get("userRole"),
    clearAuth() {
      cleared += 1;
      storage.clear();
    },
  };
  const noticesApi = {
    notifyError: (...args) => notices.push(args),
    queueNotification: (...args) => notices.push(args),
  };
  const client = {
    ...axios,
    create(options) {
      return axios.create({
        ...options,
        adapter: async (config) => {
          calls.push(config);
          const reply = await handle(config);
          const response = {
            status: reply.status ?? 200,
            statusText: "Test response",
            data: reply.data ?? {},
            config,
            headers: {},
          };
          if (response.status >= 400)
            throw new axios.AxiosError(
              "Request failed",
              "ERR_BAD_RESPONSE",
              config,
              {},
              response,
            );
          return response;
        },
      });
    },
  };
  const exports = {};
  const context = {
    exports,
    localStorage,
    window: { location },
    process: { env: { NEXT_PUBLIC_API_URL: "/api/proxy" } },
    require(name) {
      if (name === "axios") return client;
      if (name === "@/utils/auth") return auth;
      if (name === "@/lib/notifications") return noticesApi;
      if (name === "@/lib/api-error")
        return { getApiErrorMessage: (body) => body?.error };
      if (name === "@/constants/api") return { API };
      throw Error(name);
    },
  };
  vm.runInNewContext(compile("../src/lib/axios.ts"), context);
  const service = {};
  vm.runInNewContext(compile("../src/services/auth.service.ts"), {
    ...context,
    exports: service,
    require(name) {
      if (name === "@/lib/axios") return exports;
      if (["@/utils/account", "@/lib/auth-session"].includes(name)) return {};
      return context.require(name);
    },
  });
  return {
    api: exports.default,
    logout: exports.logoutSession,
    service: service.default,
    calls,
    notices,
    storage,
    location,
    get cleared() {
      return cleared;
    },
  };
}

test("a protected 401 refreshes cookies and retries the original answer PATCH once", async () => {
  const view = sessionHarness(
    async (config) => {
      assert.equal(config.withCredentials, true);
      if (config.url === API.REFRESH_TOKEN) {
        assert.equal(config.method, "post");
        assert.equal(config.data, undefined);
        assert.equal(config.headers.Authorization, false);
        return { data: { status: "success", profile_type: "Student" } };
      }
      assert.equal(config.url, "/test-series/attempts/340");
      assert.equal(config.method, "patch");
      assert.deepEqual(JSON.parse(config.data), {
        question: 9,
        options: [11, 13],
      });
      if (!config.retriedAfterRefresh) return { status: 401 };
      assert.equal(config.headers.Authorization, undefined);
      return { data: { status: "saved", remaining_seconds: 93 } };
    },
    { token: "expired-token" },
  );
  const result = await view.api.patch("/test-series/attempts/340", {
    question: 9,
    options: [11, 13],
  });
  assert.equal(result.data.status, "saved");
  assert.deepEqual(
    view.calls.map((call) => call.url),
    [
      "/test-series/attempts/340",
      API.REFRESH_TOKEN,
      "/test-series/attempts/340",
    ],
  );
  assert.equal(view.storage.has("authToken"), false);
  assert.equal(view.cleared, 0);
  assert.equal(view.location.href, "");
  assert.equal(view.notices.length, 0);
});

test("concurrent and late 401s share one rotation of a single-use refresh token", async () => {
  const rotation = deferred();
  const late = deferred();
  const view = sessionHarness(async (config) => {
    if (config.url === API.REFRESH_TOKEN) {
      await rotation.promise;
      return {};
    }
    if (config.retriedAfterRefresh) return { data: { ok: true } };
    if (config.url === "/late") await late.promise;
    return { status: 401 };
  });
  const first = view.api.get("/first");
  const second = view.api.get("/second");
  const delayed = view.api.get("/late");
  await flush();
  assert.equal(
    view.calls.filter((call) => call.url === API.REFRESH_TOKEN).length,
    1,
  );
  rotation.resolve();
  await Promise.all([first, second]);
  late.resolve();
  await delayed;
  assert.equal(
    view.calls.filter((call) => call.url === API.REFRESH_TOKEN).length,
    1,
  );
  assert.equal(view.cleared, 0);
});

test("an invalid refresh clears the session once and keeps Admin on its own login page", async () => {
  const rotation = deferred();
  const view = sessionHarness(
    async (config) => {
      if (config.url === API.REFRESH_TOKEN) await rotation.promise;
      return { status: 401 };
    },
    { role: "admin" },
  );
  const pending = Promise.allSettled([
    view.api.get("/permission/me"),
    view.api.get("/mentor/all"),
  ]);
  await flush();
  rotation.resolve();
  assert.ok((await pending).every((result) => result.status === "rejected"));
  assert.equal(view.cleared, 1);
  assert.equal(view.location.href, "/admin");
  assert.equal(view.notices.length, 1);
  assert.equal(view.calls.length, 3);
});

test("a second protected 401 after refresh redirects without another refresh attempt", async () => {
  const view = sessionHarness(async (config) => ({
    status: config.url === API.REFRESH_TOKEN ? 200 : 401,
  }));
  await assert.rejects(view.api.get("/student/profile"));
  assert.equal(
    view.calls.filter((call) => call.url === API.REFRESH_TOKEN).length,
    1,
  );
  assert.equal(view.calls.length, 3);
  assert.equal(view.cleared, 1);
  assert.equal(view.location.href, "/login");
});

test("a temporary refresh failure preserves the session and can be retried on a new request", async () => {
  let unavailable = true;
  const view = sessionHarness(async (config) => {
    if (config.url === API.REFRESH_TOKEN)
      return { status: unavailable ? 503 : 200 };
    return { status: config.retriedAfterRefresh ? 200 : 401 };
  });
  await assert.rejects(view.api.get("/student/profile"));
  assert.equal(view.cleared, 0);
  assert.equal(view.location.href, "");
  unavailable = false;
  await view.api.get("/student/profile");
  assert.equal(
    view.calls.filter((call) => call.url === API.REFRESH_TOKEN).length,
    2,
  );
});

test("wrong login credentials and public API failures never refresh or clear the current account", async () => {
  const view = sessionHarness(async () => ({ status: 401 }));
  await assert.rejects(
    view.api.post(
      API.LOGIN,
      { email: "a@example.test", password: "wrong" },
      { headers: { Authorization: false } },
    ),
  );
  await assert.rejects(view.api.get("/open/mentors"));
  assert.equal(view.calls.length, 2);
  assert.equal(view.cleared, 0);
  assert.equal(view.location.href, "");
});

test("a failed response from an older login cannot expire a newer account", async () => {
  const delay = deferred();
  const view = sessionHarness(async () => {
    await delay.promise;
    return { status: 401 };
  });
  const request = view.api.get("/student/profile");
  await flush();
  view.storage.set("authSessionId", "new-account-session");
  delay.resolve();
  await assert.rejects(request);
  assert.equal(view.calls.length, 1);
  assert.equal(view.cleared, 0);
});

test("logout waits for active cookie rotation, and the expired request is not replayed during logout", async () => {
  const rotation = deferred();
  const view = sessionHarness(async (config) => {
    if (config.url === API.REFRESH_TOKEN) {
      await rotation.promise;
      return {};
    }
    return { status: config.url === API.LOGOUT ? 200 : 401 };
  });
  const protectedRequest = view.api.get("/student/profile").catch(() => {});
  await flush();
  const first = view.logout();
  assert.equal(view.logout(), first);
  assert.equal(
    view.calls.some((call) => call.url === API.LOGOUT),
    false,
  );
  rotation.resolve();
  await Promise.all([first, protectedRequest]);
  assert.deepEqual(
    view.calls.map((call) => call.url),
    ["/student/profile", API.REFRESH_TOKEN, API.LOGOUT],
  );
});

test("confirmed logout revokes cookies before clearing local identity, with one request on repeated clicks", async () => {
  const revoke = deferred();
  const view = sessionHarness(
    async (config) => {
      assert.equal(config.url, API.LOGOUT);
      assert.equal(config.headers.Authorization, false);
      assert.equal(config.withCredentials, true);
      await revoke.promise;
      return {};
    },
    { role: "admin" },
  );
  const first = view.service.confirmLogout();
  assert.equal(view.service.confirmLogout(), first);
  await flush();
  assert.equal(view.cleared, 0);
  assert.equal(view.location.href, "");
  revoke.resolve();
  await first;
  assert.equal(view.calls.length, 1);
  assert.equal(view.cleared, 1);
  assert.equal(view.location.href, "/admin");
});

test("failed logout remains retryable and never claims success until the backend confirms", async () => {
  let fail = true;
  const view = sessionHarness(async () => ({ status: fail ? 503 : 200 }));
  await assert.rejects(view.service.confirmLogout());
  assert.equal(view.cleared, 0);
  assert.equal(view.notices.length, 0);
  assert.equal(view.location.href, "");
  fail = false;
  await view.service.confirmLogout();
  assert.equal(view.cleared, 1);
  assert.equal(view.location.href, "/login");
});

test("logout can clear an already expired session without starting a refresh loop", async () => {
  const view = sessionHarness(async () => ({ status: 401 }));
  await view.service.confirmLogout();
  assert.equal(view.calls.length, 1);
  assert.equal(view.calls[0].url, API.LOGOUT);
  assert.equal(view.cleared, 1);
});

test("a new login waits for an older refresh response before sending new credentials", async () => {
  const rotation = deferred();
  const view = sessionHarness(async (config) => {
    if (config.url === API.REFRESH_TOKEN) {
      await rotation.promise;
      return {};
    }
    if (config.url === API.LOGIN) return {};
    return { status: config.retriedAfterRefresh ? 200 : 401 };
  });
  const original = view.api.get("/student/profile");
  await flush();
  const login = view.api.post(
    API.LOGIN,
    { email: "other@example.test", password: "test-only" },
    { headers: { Authorization: false } },
  );
  await flush();
  assert.equal(
    view.calls.some((call) => call.url === API.LOGIN),
    false,
  );
  rotation.resolve();
  await Promise.all([original, login]);
  assert.equal(view.calls.filter((call) => call.url === API.LOGIN).length, 1);
});

test("an aborted answer request is not replayed after a shared refresh completes", async () => {
  const rotation = deferred();
  const view = sessionHarness(async (config) => {
    if (config.url === API.REFRESH_TOKEN) {
      await rotation.promise;
      return {};
    }
    return { status: 401 };
  });
  const controller = new AbortController();
  const pending = view.api.get("/student/profile", {
    signal: controller.signal,
  });
  await flush();
  controller.abort();
  rotation.resolve();
  await assert.rejects(pending, (error) => axios.isCancel(error));
  assert.equal(view.calls.length, 2);
  assert.equal(view.cleared, 0);
});
