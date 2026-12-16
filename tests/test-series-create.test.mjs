import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { permitted, canManageTest, ownsTest } from "../src/lib/test-series.ts";

const admin = { is_admin: true, permissions: {} };
const category = { id: 3, name: "SSC", is_active: true };

function find(tree, predicate) {
  if (!tree || typeof tree !== "object") return null;
  if (Array.isArray(tree))
    return tree.map((item) => find(item, predicate)).find(Boolean) ?? null;
  if (predicate(tree)) return tree;
  return find(tree.props?.children, predicate);
}

function harness(
  file,
  { services = {}, list, account = admin, props = {} } = {},
) {
  const state = [];
  const effects = [];
  let cursor = 0;
  let currentAccount = account;
  const react = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in state))
        state[index] = typeof initial === "function" ? initial() : initial;
      return [
        state[index],
        (next) => {
          state[index] = typeof next === "function" ? next(state[index]) : next;
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = { current: initial };
      return state[index];
    },
    useEffect(effect) {
      const index = cursor++;
      if (!(index in state)) {
        state[index] = true;
        effects.push(effect);
      }
    },
  };
  const exports = {};
  const code = ts.transpileModule(
    readFileSync(new URL(file, import.meta.url), "utf8"),
    {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText;
  vm.runInNewContext(code, {
    exports,
    AbortController,
    Error,
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "next/link") return "a";
      if (name === "next/navigation")
        return { usePathname: () => "/admin/test-series" };
      if (name === "@/components/ui/Select") return "test-select";
      if (name === "./StudentTests") return "student-tests";
      if (name === "./Leaderboard") return "leaderboard-button";
      if (name === "./AttemptButton") return "attempt-button";
      if (name === "./TestEngagement") return "test-engagement";
      if (name === "./TestCreator") return "test-creator";
      if (name === "@/lib/test-series") return { permitted, canManageTest, ownsTest };
      if (name === "@/services/test-series.service")
        return { getActiveTestCategories: async () => [category], ...services };
      if (name === "@/lib/notifications") return { notifySuccess() {} };
      if (
        name === "./PermissionsProvider" ||
        name === "@/components/test-series/PermissionsProvider"
      )
        return {
          ModuleGate: "module-gate",
          usePermissions: () => ({
            account: currentAccount,
            email: "teacher@example.test",
            can: (module, action) => permitted(currentAccount, module, action),
          }),
        };
      if (
        name === "./SeriesForm" ||
        name === "@/components/test-series/SeriesForm"
      )
        return "series-form";
      if (name === "react-icons/fi")
        return { FiBookOpen: () => null, FiPlus: () => null };
      if (name === "./TestUI" || name === "@/components/test-series/TestUI")
        return {
          TestModal: "test-modal",
          ErrorNote: "error-note",
          ConfirmDelete: "confirm-delete",
          Flag: "flag",
          Pagination: "pagination",
          primary: "primary",
          secondary: "secondary",
          input: "input",
          card: "card",
          errorText: (error) => error.message,
          useTestList: list,
        };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  return {
    tree() {
      cursor = 0;
      const tree = exports.default(props);
      return tree?.type === "module-gate"
        ? tree.props.children.type(tree.props.children.props)
        : tree;
    },
    async flush() {
      effects.splice(0).forEach((effect) => effect());
      await new Promise((resolve) => setImmediate(resolve));
    },
    account(value) {
      currentAccount = value;
    },
  };
}

async function filledForm(services = {}, account = admin) {
  const saved = [];
  const view = harness("../src/components/test-series/SeriesForm.tsx", {
    services,
    account,
    props: {
      onClose() {},
      onSaved() {
        saved.push(true);
      },
    },
  });
  view.tree();
  await view.flush();
  let tree = view.tree();
  find(
    tree,
    (node) => node.type === "input" && node.props.maxLength === 200,
  ).props.onChange({ target: { value: " SSC CGL Mock 1 " } });
  find(
    tree,
    (node) => node.props?.["aria-label"] === "Test category",
  ).props.onValueChange("3");
  find(
    tree,
    (node) => node.type === "input" && node.props.type === "number",
  ).props.onChange({ target: { value: "60" } });
  tree = view.tree();
  return { view, saved, form: find(tree, (node) => node.type === "form") };
}

test("adding a test sends an active-category draft once, even after repeated submission", async () => {
  const calls = [];
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const form = await filledForm({
    saveTestRecord: async (...args) => {
      calls.push(args);
      await pending;
    },
  });
  const first = form.form.props.onSubmit({ preventDefault() {} });
  await form.form.props.onSubmit({ preventDefault() {} });
  assert.equal(calls.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), [
    "series",
    {
      name: "SSC CGL Mock 1",
      description: "",
      category: 3,
      duration_minutes: 60,
      is_active: true,
      is_published: false,
    },
    null,
  ]);
  assert.equal(form.saved.length, 0);
  release();
  await first;
  assert.equal(form.saved.length, 1);
});

test("failed test creation keeps the form open and displays the API error", async () => {
  const form = await filledForm({
    saveTestRecord: async () => {
      throw new Error("Category is no longer active.");
    },
  });
  await form.form.props.onSubmit({ preventDefault() {} });
  assert.equal(form.saved.length, 0);
  assert.equal(
    find(
      form.view.tree(),
      (node) =>
        node.type === "error-note" &&
        node.props.message === "Category is no longer active.",
    ).props.message,
    "Category is no longer active.",
  );
});

test("revoked create permission prevents a test draft from being submitted", async () => {
  let writes = 0;
  const form = await filledForm({
    saveTestRecord: async () => {
      writes += 1;
    },
  });
  form.view.account({ is_admin: false, permissions: {} });
  const submit = find(form.view.tree(), (node) => node.type === "form");
  await submit.props.onSubmit({ preventDefault() {} });
  assert.equal(writes, 0);
  assert.equal(form.saved.length, 0);
});

test("a new draft clears old search and publication filters so it appears on the first page", () => {
  let query;
  let refreshed = 0;
  const view = harness("../src/components/test-series/SeriesList.tsx", {
    props: { basePath: "/admin/test-series" },
    services: { testFilter: (field, value) => `${field}:contains:${value}` },
    list: (kind, value) => {
      query = value;
      return {
        data: [],
        loading: false,
        error: "",
        info: { page: value.page, more_records: false },
        refresh() {
          refreshed += 1;
        },
      };
    },
  });
  let tree = view.tree();
  find(
    tree,
    (node) => node.props?.["aria-label"] === "Search tests by name",
  ).props.onChange({ target: { value: "Banking" } });
  find(
    tree,
    (node) => node.props?.["aria-label"] === "Publication status",
  ).props.onValueChange("true");
  find(view.tree(), (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  tree = view.tree();
  assert.match(query.filter, /name:contains:Banking,is_published:eq:true/);
  find(
    tree,
    (node) =>
      node.type === "button" && node.props.children === "Add test series",
  ).props.onClick();
  find(view.tree(), (node) => node.type === "series-form").props.onSaved();
  view.tree();
  assert.equal(query.filter, undefined);
  assert.equal(query.page, 1);
  assert.equal(refreshed, 1);
});

const teacherCreator = {
  id: 7,
  profile_type: "Teacher",
  is_admin: false,
  permissions: {
    test_series: { create: true, read: true },
    test_category: { read: true },
  },
};

test("the teacher profile create action follows create permission independently of read permission", () => {
  const view = harness("../src/components/teacher/TeacherTestSeries.tsx", {
    account: teacherCreator,
  });
  let tree = view.tree();
  const create = find(tree, (node) => node.type === "button");
  assert.ok(create);
  assert.ok(find(tree, (node) => node.props?.href === "/test-series/mine"));
  assert.ok(find(tree, (node) => node.props?.href === "/test-series"));
  create.props.onClick();
  assert.ok(find(view.tree(), (node) => node.type === "series-form"));

  view.account({
    ...teacherCreator,
    permissions: { test_series: { create: true, read: false } },
  });
  tree = view.tree();
  assert.ok(find(tree, (node) => node.type === "button"));
  assert.equal(
    find(tree, (node) => node.props?.href === "/test-series/mine"),
    null,
  );
  assert.equal(
    find(tree, (node) => node.props?.href === "/test-series"),
    null,
  );

  view.account({
    ...teacherCreator,
    permissions: { test_series: { read: true, create: false } },
  });
  assert.equal(
    find(view.tree(), (node) => node.type === "button"),
    null,
  );
  assert.ok(
    find(view.tree(), (node) => node.props?.href === "/test-series/mine"),
  );
  assert.ok(find(view.tree(), (node) => node.props?.href === "/test-series"));
  view.account({ ...teacherCreator, profile_type: "Student" });
  assert.equal(view.tree(), null);
  view.account(null);
  assert.equal(view.tree(), null);
});

test("saving from the profile closes the popup and provides a next step without navigating away", () => {
  const view = harness("../src/components/teacher/TeacherTestSeries.tsx", {
    account: teacherCreator,
  });
  find(view.tree(), (node) => node.type === "button").props.onClick();
  find(view.tree(), (node) => node.type === "series-form").props.onSaved();
  const tree = view.tree();
  assert.equal(
    find(tree, (node) => node.type === "series-form"),
    null,
  );
  const status = find(tree, (node) => node.props?.role === "status");
  assert.ok(find(status, (node) => node.props?.href === "/test-series/mine"));
});

test("teachers submit their own draft through the existing API form without creator fields", async () => {
  const calls = [];
  const form = await filledForm(
    {
      saveTestRecord: async (...args) => {
        calls.push(args);
      },
    },
    teacherCreator,
  );
  await form.form.props.onSubmit({ preventDefault() {} });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "series");
  assert.equal(calls[0][1].category, category.id);
  assert.equal(calls[0][1].is_published, false);
  assert.equal(calls[0][1].created_by, undefined);
  assert.equal(form.saved.length, 1);
});

test("a creator without category read access cannot load or submit categories", async () => {
  let reads = 0;
  let writes = 0;
  const view = harness("../src/components/test-series/SeriesForm.tsx", {
    account: {
      ...teacherCreator,
      permissions: { test_series: { create: true } },
    },
    services: {
      getActiveTestCategories: async () => {
        reads += 1;
        return [category];
      },
      saveTestRecord: async () => {
        writes += 1;
      },
    },
    props: { onSaved() {}, onClose() {} },
  });
  view.tree();
  await view.flush();
  const tree = view.tree();
  assert.equal(reads, 0);
  assert.ok(
    find(tree, (node) => node.props?.message?.includes("Category read access")),
  );
  await find(tree, (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  assert.equal(writes, 0);
});

test("My test series applies the signed-in owner's backend filter and excludes other teachers' published tests", () => {
  let query;
  let enabled;
  const view = harness("../src/components/test-series/SeriesList.tsx", {
    account: teacherCreator,
    props: { mineOnly: true },
    list: (_kind, value, active) => {
      query = value;
      enabled = active;
      return {
        data: [
          {
            id: 20,
            name: "My draft",
            category,
            question_count: 2,
            created_by: { id: 7, name: "teacher@example.test" },
            is_published: false,
          },
          {
            id: 21,
            name: "Another teacher's test",
            category,
            question_count: 2,
            created_by: { id: 99 },
            is_published: true,
          },
        ],
        info: { page: value.page, more_records: false },
        loading: false,
        error: "",
        refresh() {},
      };
    },
  });
  const tree = view.tree();
  assert.equal(enabled, true);
  assert.equal(query.filter, "created_by:eq:7");
  assert.ok(
    find(
      tree,
      (node) => node.type === "h2" && node.props.children === "My draft",
    ),
  );
  assert.equal(
    find(
      tree,
      (node) =>
        node.type === "h2" && node.props.children === "Another teacher's test",
    ),
    null,
  );
  find(tree, (node) => node.type === "pagination").props.onPage(3);
  view.tree();
  assert.equal(query.page, 3);
  assert.equal(query.filter, "created_by:eq:7");
});

test("own-test search and publication filters retain ownership after a draft is created", () => {
  let query;
  const view = harness("../src/components/test-series/SeriesList.tsx", {
    account: teacherCreator,
    props: { mineOnly: true },
    services: { testFilter: (field, value) => `${field}:contains:${value}` },
    list: (_kind, value) => {
      query = value;
      return {
        data: [],
        info: { page: value.page, more_records: false },
        loading: false,
        error: "",
        refresh() {},
      };
    },
  });
  let tree = view.tree();
  find(
    tree,
    (node) => node.props?.["aria-label"] === "Search tests by name",
  ).props.onChange({ target: { value: "SSC" } });
  find(
    tree,
    (node) => node.props?.["aria-label"] === "Publication status",
  ).props.onValueChange("false");
  find(view.tree(), (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  view.tree();
  assert.equal(
    query.filter,
    "created_by:eq:7,name:contains:SSC,is_published:eq:false",
  );
  tree = view.tree();
  find(
    tree,
    (node) =>
      node.type === "button" && node.props.children === "Add test series",
  ).props.onClick();
  find(view.tree(), (node) => node.type === "series-form").props.onSaved();
  view.tree();
  assert.equal(query.filter, "created_by:eq:7");
  assert.equal(query.page, 1);
});

test("a missing account ID never triggers an unfiltered My test series request", () => {
  let enabled;
  const view = harness("../src/components/test-series/SeriesList.tsx", {
    account: { ...teacherCreator, id: undefined },
    props: { mineOnly: true },
    list: (_kind, _query, active) => {
      enabled = active;
      return {
        data: [],
        info: { page: 1, more_records: false },
        loading: false,
        error: "",
        refresh() {},
      };
    },
  });
  const tree = view.tree();
  assert.equal(enabled, false);
  assert.ok(
    find(
      tree,
      (node) =>
        node.type === "error-note" &&
        node.props.message.includes("Sign in again"),
    ),
  );
});

test("teachers can browse other creators' published tests without receiving edit or delete controls for them", () => {
  let query;
  const otherTest = {
    id: 21,
    name: "Another teacher's published test",
    category,
    question_count: 30,
    is_published: true,
    is_active: true,
    created_by: { id: 99, name: "other@example.test" },
  };
  const view = harness("../src/components/test-series/SeriesList.tsx", {
    account: {
      ...teacherCreator,
      permissions: {
        ...teacherCreator.permissions,
        test_series: { read: true, create: true, update: true, delete: true },
      },
    },
    list: (_kind, value) => {
      query = value;
      return {
        data: [otherTest],
        info: { page: value.page, more_records: false },
        loading: false,
        error: "",
        refresh() {},
      };
    },
  });
  const tree = view.tree();
  assert.equal(query.filter, undefined);
  assert.ok(
    find(
      tree,
      (node) => node.type === "h2" && node.props.children === otherTest.name,
    ),
  );
  const card = find(tree, (node) => node.type === "article");
  assert.ok(find(card, (node) => node.type === "attempt-button" && node.props.series.id === otherTest.id));
  assert.ok(find(card, (node) => node.props?.href === "/test-series/21"));
  assert.equal(
    find(
      card,
      (node) => node.type === "button" && node.props.children === "Edit",
    ),
    null,
  );
  assert.equal(
    find(
      card,
      (node) => node.type === "button" && node.props.children === "Delete",
    ),
    null,
  );
  assert.ok(find(tree, (node) => node.props?.href === "/test-series/mine"));
});
