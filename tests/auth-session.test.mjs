import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import {
  permissionSessionMismatch,
  normalizeSessionRole,
} from "../src/lib/auth-session.ts";
import { API } from "../src/constants/api.ts";
import { permitted } from "../src/lib/test-series.ts";

const compiled = new Map();
function compile(path) {
  if (!compiled.has(path))
    compiled.set(
      path,
      ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
        fileName: path,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
          esModuleInterop: true,
          jsx: ts.JsxEmit.ReactJSX,
        },
      }).outputText,
    );
  return compiled.get(path);
}

function loginHarness(response, fail = false) {
  const storage = new Map([
    ["authToken", "old-student-token"],
    ["userRole", "student"],
    ["authSession", "true"],
    ["authSessionId", "old-session"],
    [
      "accountProfile",
      JSON.stringify({
        name: "Old Student",
        email: "student@example.test",
        phone: "111",
      }),
    ],
  ]);
  const localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
  };
  const events = [];
  const calls = [];
  const window = { dispatchEvent: () => events.push(new Map(storage)) };
  const cache = new Map();
  function load(path) {
    if (cache.has(path)) return cache.get(path);
    const exports = {};
    vm.runInNewContext(compile(path), {
      exports,
      localStorage,
      window,
      Event,
      Error,
      require(name) {
        if (name === "@/utils/auth") return load("../src/utils/auth.ts");
        if (name === "@/utils/account") return load("../src/utils/account.ts");
        if (name === "@/lib/auth-session") return { normalizeSessionRole };
        if (name === "@/lib/notifications") return {};
        if (name === "@/constants/api") return { API };
        if (name === "axios") return { isAxiosError: () => false };
        if (name === "@/lib/axios")
          return {
            async post(path, body, config) {
              calls.push({ path, body, config });
              if (fail) throw new Error("Invalid credentials");
              return { data: response };
            },
          };
        throw new Error(name);
      },
    });
    cache.set(path, exports);
    return exports;
  }
  return {
    storage,
    events,
    calls,
    localStorage,
    window,
    auth: load("../src/utils/auth.ts"),
    ...load("../src/services/auth.service.ts"),
  };
}

test("cookie-only Admin login removes a previous Student bearer token and replaces identity atomically", async () => {
  const view = loginHarness({ status: "success", profile_type: "Admin" });
  await view.default.adminLogin({
    email: "admin@example.test",
    password: "test-only",
  });
  assert.equal(view.storage.has("authToken"), false);
  assert.equal(view.storage.get("userRole"), "admin");
  assert.equal(view.storage.get("authSession"), "true");
  assert.notEqual(view.storage.get("authSessionId"), "old-session");
  assert.deepEqual(JSON.parse(view.storage.get("accountProfile")), {
    name: "",
    email: "admin@example.test",
    phone: "",
  });
  assert.equal(view.events.length, 1);
  assert.equal(view.events[0].get("userRole"), "admin");
  assert.equal(view.events[0].has("authToken"), false);
  assert.equal(view.calls[0].path, API.ADMIN_LOGIN);
  assert.equal(view.calls[0].config.headers.Authorization, false);
});

test("new bearer credentials replace the previous token and documented profile_type overrides an old role field", async () => {
  const view = loginHarness({
    role: "admin",
    data: { access: "new-teacher-token", profile_type: "Teacher" },
  });
  await view.default.login({
    email: "teacher@example.test",
    password: "test-only",
  });
  assert.equal(view.storage.get("authToken"), "new-teacher-token");
  assert.equal(view.storage.get("userRole"), "teacher");
  assert.equal(
    view.extractRole({ profile_type: "Student", role: "admin" }),
    "student",
  );
  assert.equal(view.extractRole({ profile_type: "not-an-admin" }), null);
});

test("OTP cookie login replaces stale credentials and stores the new account email", async () => {
  const response = { status: "success", profile_type: "Student" };
  const view = loginHarness(response);
  view.storage.set("authToken", "old-admin-token");
  view.storage.set("userRole", "admin");
  const result = await view.default.verifyEmailOTP(
    "new-student@example.test",
    "123456",
  );
  assert.equal(result.data, response);
  assert.equal(view.storage.has("authToken"), false);
  assert.equal(view.storage.get("userRole"), "student");
  assert.equal(
    JSON.parse(view.storage.get("accountProfile")).email,
    "new-student@example.test",
  );
  assert.equal(view.events.length, 1);
  assert.equal(view.calls[0].config.headers.Authorization, false);
});

test("a rejected login leaves the existing session unchanged", async () => {
  const view = loginHarness(null, true);
  const before = new Map(view.storage);
  await assert.rejects(
    view.default.adminLogin({ email: "admin@example.test", password: "wrong" }),
  );
  assert.deepEqual(view.storage, before);
  assert.equal(view.events.length, 0);
});

test("repeated cookie logins get distinct session keys and logout clears the key", async () => {
  const view = loginHarness({ profile_type: "Admin" });
  const credentials = { email: "admin@example.test", password: "test-only" };
  await view.default.adminLogin(credentials);
  const first = view.auth.getAuthSessionIdSnapshot();
  await view.default.adminLogin(credentials);
  assert.notEqual(view.auth.getAuthSessionIdSnapshot(), first);
  view.auth.clearAuth();
  assert.equal(view.auth.getAuthSessionIdSnapshot(), null);
  assert.equal(view.storage.has("authSession"), false);
});

test("permission identities reject the screenshot's Admin/Student mismatch and accept valid profile types", () => {
  assert.equal(
    permissionSessionMismatch(
      { profile_type: "Student", is_admin: false },
      "admin",
    ),
    true,
  );
  assert.equal(
    permissionSessionMismatch(
      { profile_type: "Admin", is_admin: false },
      "admin",
    ),
    true,
  );
  assert.equal(
    permissionSessionMismatch(
      { profile_type: "Unknown", is_admin: false },
      "student",
    ),
    true,
  );
  assert.equal(
    permissionSessionMismatch(
      { profile_type: "Admin", is_admin: true },
      "admin",
    ),
    false,
  );
  assert.equal(
    permissionSessionMismatch(
      { profile_type: "Teacher", is_admin: false },
      "teacher",
    ),
    false,
  );
  assert.equal(
    permissionSessionMismatch(
      { profile_type: "Staff", is_admin: false },
      "staff",
    ),
    false,
  );
  assert.equal(
    permissionSessionMismatch(
      { profile_type: "Parent", is_admin: false },
      "student",
    ),
    false,
  );
});

test("login requests suppress stale Authorization while normal API requests keep the current bearer token", () => {
  let intercept;
  const exports = {};
  vm.runInNewContext(compile("../src/lib/axios.ts"), {
    exports,
    process: { env: {} },
    window: {},
    localStorage: { getItem: () => "old-student-token" },
    require(name) {
      if (name === "axios")
        return {
          create: () => ({
            interceptors: {
              request: {
                use(handler) {
                  intercept = handler;
                },
              },
              response: { use() {} },
            },
          }),
        };
      if (name === "@/utils/auth") return { getIsAuthenticatedSnapshot: () => true };
      return {};
    },
  });
  const login = intercept({ headers: { Authorization: false } });
  assert.equal(login.headers.Authorization, false);
  const regular = intercept({ headers: {} });
  assert.equal(regular.headers.Authorization, "Bearer old-student-token");
});

test("the permissions provider denies mismatched sessions and offers reauthentication", async () => {
  const view = loginHarness(null);
  view.storage.set("userRole", "admin");
  const state = [];
  const effects = [];
  const redirects = [];
  let cursor = 0;
  const exports = {};
  vm.runInNewContext(
    compile("../src/components/test-series/PermissionsProvider.tsx"),
    {
      exports,
      window: {
        ...view.window,
        location: {
          replace(path) {
            redirects.push(path);
          },
        },
        setInterval() {
          return 1;
        },
        clearInterval() {},
        addEventListener() {},
        removeEventListener() {},
      },
      require(name) {
        if (name === "react/jsx-runtime") return jsxRuntime;
        if (name === "react")
          return {
            ...React,
            useState(initial) {
              const index = cursor++;
              if (!(index in state)) state[index] = initial;
              return [
                state[index],
                (next) => {
                  state[index] =
                    typeof next === "function" ? next(state[index]) : next;
                },
              ];
            },
            useCallback: (fn) => fn,
            useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
            useEffect(effect) {
              if (effects.length === 0) effects.push(effect);
            },
          };
        if (name === "@/utils/auth") return view.auth;
        if (name === "@/utils/account")
          return {
            getAccountSnapshot: () => view.storage.get("accountProfile"),
            parseAccountProfile: JSON.parse,
          };
        if (name === "@/lib/auth-session") return { permissionSessionMismatch };
        if (name === "@/lib/test-series") return { permitted };
        if (name === "@/services/permission.service")
          return {
            getMyPermissions: async () => ({
              profile_type: "Student",
              is_admin: false,
              permissions: {},
            }),
          };
        throw new Error(name);
      },
    },
  );
  exports.PermissionsProvider({ children: null });
  effects[0]();
  await new Promise((resolve) => setImmediate(resolve));
  cursor = 0;
  const access = exports.PermissionsProvider({ children: null }).props.value;
  assert.equal(access.sessionMismatch, true);
  assert.equal(access.account, null);
  assert.equal(access.can("test_series", "create"), false);
  assert.match(access.error, /API identifies you as Student/);
  assert.equal(typeof access.signInAgain, "function");
  access.signInAgain();
  assert.deepEqual(redirects, ["/admin"]);
  assert.equal(view.storage.has("authToken"), false);
  assert.equal(view.storage.has("userRole"), false);
});
