import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { permitted } from "../src/lib/test-series.ts";
import { permissionSessionMismatch } from "../src/lib/auth-session.ts";

const account = { id: 7, profile_type: "Student", is_admin: false, permissions: { test_series: { read: true } } };
function harness(load = async () => account) {
  const state = [], effects = [], listeners = new Map(), requests = [], timers = [];
  let cursor = 0, now = 0, session = "student-a", role = "student", token = "legacy-token";
  let profile = JSON.stringify({ name: "Student A", email: "a@example.test" });
  const document = { visibilityState: "visible" };
  let interval;
  const react = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
      return [state[index], (next) => { state[index] = typeof next === "function" ? next(state[index]) : next; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = { current: initial };
      return state[index];
    },
    useCallback: (fn) => fn,
    useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
    useEffect(effect, deps) {
      const index = cursor++, previous = state[index];
      if (!previous?.deps || deps.some((value, at) => value !== previous.deps[at])) {
        state[index] = { deps, cleanup: previous?.cleanup };
        effects.push(() => { state[index].cleanup?.(); state[index].cleanup = effect(); });
      }
    },
  };
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL("../src/components/test-series/PermissionsProvider.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(code, {
    exports, document,
    Date: class extends Date { static now() { return now; } },
    window: {
      setInterval(callback, delay) { timers.push(delay); interval = callback; return 1; },
      clearInterval() { interval = undefined; },
      addEventListener(name, handler) { if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(handler); },
      removeEventListener(name, handler) { listeners.get(name)?.delete(handler); },
    },
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "@/lib/test-series") return { permitted };
      if (name === "@/lib/auth-session") return { permissionSessionMismatch };
      if (name === "@/utils/auth") return {
        getIsAuthenticatedSnapshot: () => !!session,
        getAuthSessionIdSnapshot: () => session,
        getRole: () => role, getToken: () => token, subscribeToRoleChanges() {}, clearAuth() {},
      };
      if (name === "@/utils/account") return { getAccountSnapshot: () => profile, parseAccountProfile: JSON.parse };
      if (name === "@/services/permission.service") return {
        getMyPermissions: async (key) => { requests.push(key); return load(key); },
      };
      throw new Error(name);
    },
  });
  return {
    requests, document, timers, listeners,
    render() { cursor = 0; return exports.PermissionsProvider({ children: null }).props.value; },
    async flush() { effects.splice(0).forEach((effect) => effect()); await new Promise((resolve) => setImmediate(resolve)); },
    advance(ms) { now += ms; },
    focus() { for (const handler of listeners.get("focus") ?? []) handler({ type: "focus" }); },
    updatePermissions() { for (const handler of listeners.get("permissions-updated") ?? []) handler({ type: "permissions-updated" }); },
    interval() { interval?.(); },
    profile(value) { profile = JSON.stringify(value); },
    login(value, nextRole = "student") { session = value; role = nextRole; },
    rotateToken() { token = null; },
    replaceEffects() { for (const item of state) if (item?.cleanup) { item.cleanup(); item.deps = null; } },
  };
}

test("page load checks permissions once without registering timers or focus listeners", async () => {
  const view = harness();
  view.render(); await view.flush();
  for (let i = 0; i < 5; i++) { view.advance(3000); view.focus(); await view.flush(); }
  assert.equal(view.requests.length, 1);
  view.advance(15000); view.interval(); await view.flush();
  assert.equal(view.requests.length, 1);
  assert.equal(view.timers.length, 0);
  assert.equal(view.listeners.size, 0);
  assert.equal(view.render().can("test_series", "read"), true);
});

test("profile display updates and token rotation do not change the permission session", async () => {
  const view = harness();
  view.render(); await view.flush();
  view.profile({ name: "Updated Student", email: "updated@example.test" });
  assert.equal(view.render().email, "updated@example.test"); await view.flush();
  view.rotateToken(); view.render(); await view.flush();
  assert.equal(view.requests.length, 1);
});

test("permission events do not automatically recheck; manual retry explicitly reloads permissions", async () => {
  const view = harness();
  view.render(); await view.flush();
  view.updatePermissions(); await view.flush();
  assert.equal(view.requests.length, 1);
  view.render().refresh(); view.render(); await view.flush();
  assert.equal(view.requests.length, 2);
});

test("returning to the page after a long absence does not request permissions automatically", async () => {
  const view = harness();
  view.render(); await view.flush();
  view.document.visibilityState = "hidden"; view.advance(60000); view.interval(); await view.flush();
  assert.equal(view.requests.length, 1);
  view.document.visibilityState = "visible"; view.focus(); await view.flush();
  assert.equal(view.requests.length, 1);
});

test("permission failures remain denied without focus retry storms; explicit retry still works", async () => {
  let fails = true;
  const view = harness(async () => { if (fails) throw new Error("Offline"); return account; });
  view.render(); await view.flush();
  for (let i = 0; i < 3; i++) { view.advance(3000); view.focus(); await view.flush(); }
  assert.equal(view.requests.length, 1);
  assert.equal(view.render().account, null);
  assert.match(view.render().error, /Unable to load/);
  fails = false; view.render().refresh(); view.render(); await view.flush();
  assert.equal(view.requests.length, 2);
  assert.equal(view.render().account.id, 7);
});

test("new logins revalidate immediately and old login responses cannot replace them", async () => {
  const pending = [];
  const view = harness(() => new Promise((resolve) => pending.push(resolve)));
  view.render(); await view.flush();
  view.login("student-b"); view.render(); await view.flush();
  assert.equal(view.requests.length, 2);
  pending[1]({ ...account, id: 8 }); await view.flush();
  pending[0](account); await view.flush();
  assert.equal(view.render().account.id, 8);
});

test("a development replacement mount still receives the initial permission response", async () => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  const view = harness(() => pending);
  view.render(); await view.flush();
  view.replaceEffects(); view.render(); await view.flush();
  release(account); await view.flush();
  assert.equal(view.render().loading, false);
  assert.equal(view.render().account.id, 7);
});
