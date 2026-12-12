import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { parseAccountProfile } from "../src/utils/account.ts";
import { getInitials } from "../src/utils/teacherDisplay.ts";
import { API } from "../src/constants/api.ts";

const compiled = new Map();
function code(path) {
  if (!compiled.has(path)) compiled.set(path, ts.transpileModule(
    readFileSync(new URL(path, import.meta.url), "utf8"), {
      fileName: path,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
    },
  ).outputText);
  return compiled.get(path);
}
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};
const profile = (first, last, photo = null) => ({
  profile: { user: { first_name: first, last_name: last, email: `${first}@example.test` }, profile_pic: photo },
  basicUser: null,
});

function accountProvider({ authenticated = true, role = "student", load = async () => profile("Vishal", "Yadav") } = {}) {
  const auth = { authenticated, role, session: "first", stored: JSON.stringify({ name: "", email: "signin@example.test" }) };
  const states = [];
  const effects = new Map();
  const events = new Map();
  const reads = [];
  let cursor = 0;
  const exports = {};
  vm.runInNewContext(code("../src/components/auth/AccountProvider.tsx"), {
    exports,
    window: {
      addEventListener: (name, callback) => events.set(name, callback),
      removeEventListener: (name) => events.delete(name),
    },
    require(name) {
      if (name === "react") return {
        ...React,
        useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
        useState(initial) {
          const index = cursor++;
          if (!(index in states)) states[index] = initial;
          return [states[index], (next) => { states[index] = typeof next === "function" ? next(states[index]) : next; }];
        },
        useEffect(effect, deps) {
          const index = cursor++;
          if (!states[index] || deps.some((value, i) => value !== states[index].deps[i])) {
            const cleanup = states[index]?.cleanup;
            states[index] = { deps, cleanup };
            effects.set(index, effect);
          }
        },
      };
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "@/utils/account") return { getAccountSnapshot: () => auth.stored, parseAccountProfile };
      if (name === "@/utils/auth") return {
        getIsAuthenticatedSnapshot: () => auth.authenticated,
        getAuthSessionIdSnapshot: () => auth.session,
        getRole: () => auth.role,
        subscribeToRoleChanges() {},
      };
      if (name === "@/utils/teacherDisplay") return { getInitials };
      if (name === "@/services/student.service" || name === "@/services/mentor.service") return {
        getMyProfile() { reads.push(name); return load(); },
      };
      throw Error(name);
    },
  });
  function render() {
    cursor = 0;
    return exports.AccountProvider({ children: "page" }).props.value;
  }
  return {
    auth, reads, render,
    refresh: () => events.get("account-profile-updated")(),
    async settle() {
      render();
      for (const [index, effect] of effects) {
        states[index].cleanup?.();
        states[index].cleanup = effect();
      }
      effects.clear();
      await new Promise((resolve) => setImmediate(resolve));
      return render();
    },
  };
}

test("shared account resolves real profile details and retains them across page renders", async () => {
  const view = accountProvider({ load: async () => profile("Vishal", "Yadav", "/photo.jpg") });
  const account = await view.settle();
  assert.equal(account.name, "Vishal Yadav");
  assert.equal(account.initials, "VY");
  assert.equal(account.photo, "/photo.jpg");
  assert.equal(account.profileHref, "/profile");
  await view.settle();
  await view.settle();
  assert.equal(view.reads.length, 1);
});

test("account uses basic user details before profile creation and refreshes after a save", async () => {
  let response = { profile: null, basicUser: { first_name: "First", last_name: "Student", email: "student@example.test" } };
  const view = accountProvider({ load: async () => response });
  assert.equal((await view.settle()).name, "First Student");
  response = profile("Updated", "Student", "/new.jpg");
  view.refresh();
  const updated = await view.settle();
  assert.equal(updated.name, "Updated Student");
  assert.equal(updated.photo, "/new.jpg");
  assert.equal(view.reads.length, 2);
});

test("account switches hide old identity immediately and ignore an old session response", async () => {
  const old = deferred();
  const next = deferred();
  let request = old;
  const view = accountProvider({ load: () => request.promise });
  await view.settle();
  view.auth.session = "second";
  view.auth.stored = JSON.stringify({ name: "New Account", email: "new@example.test" });
  request = next;
  assert.equal(view.render().name, "New Account");
  await view.settle();
  next.resolve(profile("New", "Teacher", "/new.jpg"));
  await view.settle();
  old.resolve(profile("Old", "Student", "/old.jpg"));
  const account = await view.settle();
  assert.equal(account.name, "New Teacher");
  assert.equal(account.photo, "/new.jpg");
  view.auth.authenticated = false;
  assert.equal(view.render().authenticated, false);
  assert.equal(view.render().photo, null);
});

test("guests never request a private profile; failed requests keep sign-in display details", async () => {
  const guest = accountProvider({ authenticated: false });
  await guest.settle();
  assert.equal(guest.reads.length, 0);
  const unavailable = accountProvider({ load: async () => { throw Error("Unavailable"); } });
  assert.equal((await unavailable.settle()).name, "signin@example.test");
});

for (const role of ["teacher", "staff", "admin", "parent"]) {
  test(`${role} account uses its own profile service and navigation destination`, async () => {
    const view = accountProvider({ role });
    const account = await view.settle();
    assert.equal(view.reads[0], role === "parent" ? "@/services/student.service" : "@/services/mentor.service");
    assert.equal(account.profileHref, role === "admin" || role === "staff" ? "/admin/profile" : "/profile");
    assert.equal(account.dashboardHref, role === "admin" || role === "staff" ? "/admin/dashboard" : role === "teacher" ? "/dashboard" : "/student");
  });
}

for (const kind of ["student", "mentor"]) {
  test(`${kind} profile requests deduplicate within a session without reusing a previous account's request`, async () => {
    let session = "first";
    const replies = [];
    const exports = {};
    vm.runInNewContext(code(`../src/services/${kind}.service.ts`), {
      exports,
      window: { localStorage: { getItem: () => session } },
      require(name) {
        if (name === "@/constants/api") return { API };
        if (name === "axios") return { isAxiosError: () => false };
        if (name === "@/lib/axios") return { get() { const reply = deferred(); replies.push(reply); return reply.promise; } };
        throw Error(name);
      },
    });
    const service = exports.default;
    const first = service.getMyProfile();
    assert.equal(service.getMyProfile(), first);
    session = "second";
    const second = service.getMyProfile();
    assert.notEqual(first, second);
    replies[0].resolve({ data: { data: { id: null, user: { first_name: "Old" } } } });
    await first;
    assert.equal(service.getMyProfile(), second);
    replies[1].resolve({ data: { data: [{ user: { first_name: "New" } }] } });
    assert.equal((await second).profile.user.first_name, "New");
    assert.equal(replies.length, 2);
  });
}

test("account controls link to the signed-in profile and keep the existing logout confirmation flow", () => {
  let account = { authenticated: true, name: "Vishal Yadav", initials: "VY", photo: null, profileHref: "/admin/profile" };
  let logoutCalls = 0;
  const exports = {};
  vm.runInNewContext(code("../src/components/common/AccountActions.tsx"), {
    exports,
    require(name) {
      if (name === "react") return { useState: (value) => [value, () => {}] };
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
      if (name === "@/components/auth/AccountProvider") return { useAccountDisplay: () => account };
      if (name === "@/services/auth.service") return { logout() { logoutCalls += 1; } };
      throw Error(name);
    },
  });
  const html = renderToStaticMarkup(exports.default({}));
  assert.match(html, /Vishal Yadav/);
  assert.match(html, /href="\/admin\/profile"/);
  assert.match(html, /Logout/);
  exports.default({}).props.children[1].props.onClick();
  assert.equal(logoutCalls, 1);
  const disabled = exports.default({ disabled: true });
  assert.equal(disabled.props.children[1].props.disabled, true);
  let prevented = false;
  disabled.props.children[0].props.onClick({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  account = { ...account, authenticated: false };
  assert.equal(exports.default({}), null);
});
