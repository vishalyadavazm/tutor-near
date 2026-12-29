import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as catalogHelpers from "../src/lib/test-catalog.ts";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import {
  permitted,
  canManageTest,
  ownsTest,
  canManageSubCategory,
} from "../src/lib/test-series.ts";

const admin = { is_admin: true, permissions: {} };
const category = { id: 3, name: "SSC", is_active: true };
const subCategory = {
  id: 13,
  name: "SSC Pre 2027",
  category,
  is_active: true,
  order: 0,
  test_count: 0,
  created_by: { id: 7 },
};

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
    useEffect(effect, deps) {
      const index = cursor++;
      const previous = state[index];
      if (
        !previous ||
        !deps ||
        deps.some((value, position) => value !== previous.deps?.[position])
      ) {
        state[index] = { deps, cleanup: previous?.cleanup };
        effects.push(() => {
          state[index].cleanup?.();
          state[index].cleanup = effect();
        });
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
      if (name === "@/lib/test-catalog") return catalogHelpers;
      if (name === "./TestCatalogFilters") return "catalog-filters";
      if (name === "./SubCategoryForm") return "subcategory-form";
      if (name === "next/link") return "a";
      if (name === "next/navigation")
        return { usePathname: () => "/admin/test-series" };
      if (name === "@/components/ui/Select") return "test-select";
      if (name === "./StudentTests") return "student-tests";
      if (name === "./Leaderboard") return "leaderboard-button";
      if (name === "./AttemptButton") return "attempt-button";
      if (name === "./TestEngagement") return "test-engagement";
      if (name === "./TestCreator") return "test-creator";
      if (name === "@/lib/test-series")
        return { permitted, canManageTest, ownsTest, canManageSubCategory };
      if (name === "@/services/test-series.service")
        return {
          getActiveTestCategories: async () => [category],
          getTestSubCategories: async () => [subCategory],
          ...services,
        };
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
  view.tree();
  await view.flush();
  find(
    view.tree(),
    (node) => node.props?.["aria-label"] === "Test subcategory",
  ).props.onValueChange("13");
  find(
    tree,
    (node) => node.type === "input" && node.props.type === "number",
  ).props.onChange({ target: { value: "60" } });
  tree = view.tree();
  return { view, saved, form: find(tree, (node) => node.type === "form") };
}

test("adding a test sends an active-subcategory draft once, even after repeated submission", async () => {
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
      sub_category: 13,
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
    test_sub_category: { create: true, read: true },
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
  assert.equal(calls[0][1].sub_category, subCategory.id);
  assert.equal(calls[0][1].category, undefined);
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
  assert.ok(
    find(
      card,
      (node) =>
        node.type === "attempt-button" && node.props.series.id === otherTest.id,
    ),
  );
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

test("test creation requests owned active subcategories and rejects another teacher's selection", async () => {
  const queries = [];
  let writes = 0;
  const form = await filledForm(
    {
      getTestSubCategories: async (options) => {
        queries.push(options);
        return [
          subCategory,
          { ...subCategory, id: 14, created_by: { id: 99 } },
          { ...subCategory, id: 15, is_active: false },
        ];
      },
      saveTestRecord: async () => {
        writes += 1;
      },
    },
    teacherCreator,
  );
  assert.deepEqual(JSON.parse(JSON.stringify(queries)), [
    { categoryId: 3, ownerId: 7, activeOnly: true },
  ]);
  const select = find(
    form.view.tree(),
    (node) => node.props?.["aria-label"] === "Test subcategory",
  );
  assert.deepEqual(
    Array.from(select.props.options, (item) => item.value),
    ["", 13],
  );
  select.props.onValueChange("14");
  await find(form.view.tree(), (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  assert.equal(writes, 0);
});

test("a missing account ID or revoked subcategory read access never requests other teachers' dropdown choices", async () => {
  for (const account of [
    { ...teacherCreator, id: undefined },
    {
      ...teacherCreator,
      permissions: {
        test_category: { read: true },
        test_series: { create: true },
      },
    },
  ]) {
    let reads = 0;
    let writes = 0;
    const view = harness("../src/components/test-series/SeriesForm.tsx", {
      account,
      services: {
        getTestSubCategories: async () => {
          reads += 1;
          return [subCategory];
        },
        saveTestRecord: async () => {
          writes += 1;
        },
      },
      props: { onSaved() {}, onClose() {} },
    });
    view.tree();
    await view.flush();
    await find(view.tree(), (node) => node.type === "form").props.onSubmit({
      preventDefault() {},
    });
    assert.equal(reads, 0);
    assert.equal(writes, 0);
  }
});

test("Admin can select any active subcategory and changing category clears the old subcategory", async () => {
  const form = await filledForm({
    getTestSubCategories: async (options) => {
      assert.equal(options.ownerId, undefined);
      return [subCategory, { ...subCategory, id: 14, created_by: { id: 99 } }];
    },
  });
  let select = find(
    form.view.tree(),
    (node) => node.props?.["aria-label"] === "Test subcategory",
  );
  assert.equal(select.props.options.length, 3);
  select.props.onValueChange("14");
  find(
    form.view.tree(),
    (node) => node.props?.["aria-label"] === "Test category",
  ).props.onValueChange("");
  select = find(
    form.view.tree(),
    (node) => node.props?.["aria-label"] === "Test subcategory",
  );
  assert.equal(select.props.value, "");
  assert.equal(select.props.options.length, 1);
});

test("editing a migrated test under a now inactive subcategory preserves its parent without sending category", async () => {
  const writes = [];
  const record = {
    id: 20,
    name: "Migrated test",
    category,
    sub_category: { id: 13, name: "General" },
    is_active: true,
    created_by: { id: 7 },
  };
  const view = harness("../src/components/test-series/SeriesForm.tsx", {
    services: {
      getTestSubCategories: async () => [],
      saveTestRecord: async (...args) => {
        writes.push(args);
      },
    },
    props: { record, onSaved() {}, onClose() {} },
  });
  view.tree();
  await view.flush();
  await find(view.tree(), (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  assert.equal(writes.length, 1);
  assert.equal(writes[0][2], 20);
  assert.equal(writes[0][1].category, undefined);
  assert.equal(writes[0][1].sub_category, undefined);
});

test("creating a subcategory sends category and order but only Admin can send is_active", async () => {
  for (const account of [teacherCreator, admin]) {
    const writes = [];
    let saved = 0;
    const view = harness("../src/components/test-series/SubCategoryForm.tsx", {
      account,
      services: {
        saveTestRecord: async (...args) => {
          writes.push(args);
        },
      },
      props: {
        onSaved() {
          saved += 1;
        },
        onClose() {},
      },
    });
    view.tree();
    await view.flush();
    find(
      view.tree(),
      (node) => node.props?.["aria-label"] === "Subcategory category",
    ).props.onValueChange("3");
    find(
      view.tree(),
      (node) => node.type === "input" && node.props.maxLength === 100,
    ).props.onChange({ target: { value: " SSC Pre 2027 " } });
    await find(view.tree(), (node) => node.type === "form").props.onSubmit({
      preventDefault() {},
    });
    assert.equal(writes.length, 1);
    assert.equal(writes[0][0], "sub-categories");
    assert.equal(writes[0][1].name, "SSC Pre 2027");
    assert.equal(writes[0][1].category, 3);
    assert.equal(writes[0][1].order, 0);
    assert.equal(writes[0][1].is_active, account.is_admin ? true : undefined);
    assert.equal(saved, 1);
  }
});

test("subcategory updates require ownership and submit rechecks permissions", async () => {
  let writes = 0;
  const account = {
    ...teacherCreator,
    permissions: {
      ...teacherCreator.permissions,
      test_sub_category: { read: true, update: true },
    },
  };
  const view = harness("../src/components/test-series/SubCategoryForm.tsx", {
    account,
    services: {
      saveTestRecord: async () => {
        writes += 1;
      },
    },
    props: {
      record: { ...subCategory, created_by: { id: 99 } },
      onSaved() {},
      onClose() {},
    },
  });
  view.tree();
  await view.flush();
  await find(view.tree(), (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  assert.equal(writes, 0);
});

test("subcategory management preserves own filters across search and pagination and never grants another owner's edit controls", () => {
  let query;
  const account = {
    ...teacherCreator,
    permissions: {
      ...teacherCreator.permissions,
      test_sub_category: {
        read: true,
        create: true,
        update: true,
        delete: true,
      },
    },
  };
  const view = harness("../src/components/test-series/SubCategoryManager.tsx", {
    account,
    services: { testFilter: (field, value) => `${field}:contains:${value}` },
    list: (kind, value) => {
      assert.equal(kind, "sub-categories");
      query = value;
      return {
        data: [subCategory, { ...subCategory, id: 99, created_by: { id: 99 } }],
        loading: false,
        error: "",
        info: { page: value.page, per_page: 10, total_records: 21 },
        refresh() {},
      };
    },
  });
  let tree = view.tree();
  assert.equal(query.filter, "created_by:eq:7");
  assert.equal(query.per_page, 10);
  find(
    tree,
    (node) => node.props?.["aria-label"] === "Search subcategories",
  ).props.onChange({ target: { value: "Pre" } });
  find(view.tree(), (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  tree = view.tree();
  find(tree, (node) => node.type === "pagination").props.onPage(3);
  view.tree();
  assert.equal(query.page, 3);
  assert.equal(query.filter, "name:contains:Pre,created_by:eq:7");
  find(
    view.tree(),
    (node) => node.props?.["aria-label"] === "Subcategory ownership",
  ).props.onValueChange("all");
  tree = view.tree();
  const cards = [];
  function collect(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(collect);
    if (node.type === "article") cards.push(node);
    collect(node.props?.children);
  }
  collect(tree);
  assert.equal(cards.length, 2);
  assert.ok(
    find(
      cards[0],
      (node) => node.type === "button" && node.props.children === "Edit",
    ),
  );
  assert.equal(
    find(
      cards[1],
      (node) => node.type === "button" && node.props.children === "Edit",
    ),
    null,
  );
  assert.ok(
    find(
      cards[0],
      (node) => node.props?.href === "/test-series?sub_category=13",
    ),
  );
});

test("browse filters can derive categories from readable subcategories without requesting category access", async () => {
  const changes = [];
  let categoryReads = 0;
  const props = {
    value: { ...catalogHelpers.defaultTestFilters, subCategory: "13" },
    onChange: (value) => changes.push(value),
    creatorId: 7,
  };
  const view = harness("../src/components/test-series/TestCatalogFilters.tsx", {
    account: {
      ...teacherCreator,
      permissions: { test_sub_category: { read: true } },
    },
    props,
    services: {
      getActiveTestCategories: async () => {
        categoryReads += 1;
        return [];
      },
      getTestSubCategories: async (query) => {
        assert.equal(query.ownerId, 7);
        return [subCategory];
      },
    },
  });
  view.tree();
  await view.flush();
  assert.equal(categoryReads, 0);
  const categorySelect = find(
    view.tree(),
    (node) => node.props?.["aria-label"] === "Filter test category",
  );
  assert.equal(categorySelect.props.options[1].value, 3);
  categorySelect.props.onValueChange("3");
  assert.equal(changes[0].subCategory, "");
});

test("catalog loads complete dropdowns on demand, without Load more or rerender requests", async () => {
  let categoryReads = 0, subCategoryReads = 0;
  const props = { value: { ...catalogHelpers.defaultTestFilters }, onChange() {} };
  const view = harness("../src/components/test-series/TestCatalogFilters.tsx", {
    props,
    services: {
      getActiveTestCategories: async () => { categoryReads++; return [category]; },
      getTestSubCategories: async () => {
        subCategoryReads++;
        return Array.from({ length: 25 }, (_, index) => ({ ...subCategory, id: index + 1 }));
      },
    },
  });
  view.tree(); await view.flush();
  assert.equal(subCategoryReads, 0);
  find(view.tree(), (node) => node.props?.["aria-label"] === "Filter test subcategory").props.onOpen();
  view.tree(); await view.flush();
  for (let i = 0; i < 4; i++) { view.tree(); await view.flush(); }
  assert.equal(categoryReads, 1);
  assert.equal(subCategoryReads, 1);
  const select = find(view.tree(), (node) => node.props?.["aria-label"] === "Filter test subcategory");
  assert.equal(select.props.options.length, 26);
  assert.equal(find(view.tree(), (node) => node.type === "button" && node.props.children === "Load more subcategories"), null);
  props.value = { ...props.value, sort: "name,id" };
  view.tree(); await view.flush();
  select.props.onOpen(); view.tree(); await view.flush();
  assert.equal(categoryReads, 1);
  assert.equal(subCategoryReads, 1);
});

test("student, teacher and admin catalogs do not fetch subcategories on initial page load", async () => {
  for (const role of ["Student", "Teacher", "Admin"]) {
    let reads = 0;
    const view = harness("../src/components/test-series/TestCatalogFilters.tsx", {
      account: { id: 7, profile_type: role, is_admin: role === "Admin", permissions: { test_category: { read: true }, test_sub_category: { read: true } } },
      props: { value: { ...catalogHelpers.defaultTestFilters }, onChange() {} },
      services: { getTestSubCategories: async () => { reads++; return [subCategory]; } },
    });
    view.tree(); await view.flush(); view.tree(); await view.flush();
    assert.equal(reads, 0, role);
    find(view.tree(), (node) => node.props?.["aria-label"] === "Filter test subcategory").props.onOpen();
    view.tree(); await view.flush();
    assert.equal(reads, 1, role);
  }
});

test("category changes cancel unused subcategory loads while keeping categories available", async () => {
  const props = { value: { ...catalogHelpers.defaultTestFilters }, onChange() {} };
  const requests = [], pending = [];
  const view = harness("../src/components/test-series/TestCatalogFilters.tsx", {
    props,
    services: { getTestSubCategories: (query, signal) => new Promise((resolve) => { requests.push({ query, signal }); pending.push(resolve); }) },
  });
  view.tree(); await view.flush();
  assert.equal(find(view.tree(), (node) => node.props?.["aria-label"] === "Filter test category").props.disabled, false);
  props.value = { ...props.value, category: "3" }; view.tree(); await view.flush();
  assert.equal(requests[0].query.categoryId, 3);
  props.value = { ...props.value, category: "4" }; view.tree(); await view.flush();
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(requests[1].query.categoryId, 4);
  pending[1]([{ ...subCategory, id: 14, category: { id: 4, name: "Banking" } }]); await view.flush();
  pending[0]([subCategory]); await view.flush();
  const select = find(view.tree(), (node) => node.props?.["aria-label"] === "Filter test subcategory");
  assert.deepEqual(Array.from(select.props.options, (option) => option.value), ["", 14]);
});

test("test form loads all subcategories only after selecting a category and keeps categories available", async () => {
  let categoryReads = 0;
  const requests = [], pending = [];
  const view = harness("../src/components/test-series/SeriesForm.tsx", {
    props: { onClose() {}, onSaved() {} },
    services: {
      getActiveTestCategories: async () => { categoryReads++; return [category, { ...category, id: 4 }]; },
      getTestSubCategories: (query, signal) => new Promise((resolve) => {
        requests.push({ query, signal }); pending.push(resolve);
      }),
    },
  });
  view.tree(); await view.flush();
  assert.equal(requests.length, 0);
  find(view.tree(), (node) => node.props?.["aria-label"] === "Test category").props.onValueChange("3");
  view.tree(); await view.flush();
  assert.equal(requests[0].query.categoryId, 3);
  assert.equal(find(view.tree(), (node) => node.props?.["aria-label"] === "Test category").props.disabled, false);
  assert.equal(find(view.tree(), (node) => node.props?.["aria-label"] === "Test subcategory").props.disabled, true);
  find(view.tree(), (node) => node.props?.["aria-label"] === "Test category").props.onValueChange("4");
  view.tree(); await view.flush();
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(requests[1].query.categoryId, 4);
  pending[1](Array.from({ length: 25 }, (_, index) => ({ ...subCategory, id: 100 + index, category: { ...category, id: 4 } })));
  await view.flush();
  pending[0]([subCategory]); await view.flush();
  const select = find(view.tree(), (node) => node.props?.["aria-label"] === "Test subcategory");
  assert.equal(select.props.options.length, 26);
  assert.equal(select.props.options[1].value, 100);
  assert.equal(categoryReads, 1);
});

test("subcategory errors stop form loading and stay visible with a retry action", async () => {
  let reads = 0;
  const record = { id: 20, name: "Test", category, sub_category: subCategory, created_by: { id: 7 } };
  const view = harness("../src/components/test-series/SeriesForm.tsx", {
    props: { record, onClose() {}, onSaved() {} },
    services: { getTestSubCategories: async () => { reads++; throw new Error("The server could not load subcategories."); } },
  });
  view.tree(); await view.flush();
  const tree = view.tree();
  assert.equal(reads, 1);
  assert.ok(find(tree, (node) => node.type === "error-note" && node.props.message.includes("could not load subcategories")));
  assert.equal(find(tree, (node) => node.props?.role === "status"), null);
  assert.ok(find(tree, (node) => node.type === "button" && node.props.children === "Retry options"));
});
