import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as catalogHelpers from "../src/lib/test-catalog.ts";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { API } from "../src/constants/api.ts";
import { collectAllOptions } from "../src/lib/collect-options.ts";
import { createSharedOptions } from "../src/lib/shared-options.ts";
import {
  permitted,
  ownsTest,
  canManageTest,
  canManageSubCategory,
  validateQuestion,
  validateTestImage,
  questionPayload,
} from "../src/lib/test-series.ts";

const admin = { is_admin: true, profile_type: "Admin", permissions: {} };
const teacher = {
  is_admin: false,
  profile_type: "Teacher",
  permissions: {
    test_category: { read: true },
    test_series: { read: true, create: true, update: true, delete: true },
  },
};
const series = {
  id: 5,
  name: "SSC Mock 1",
  question_count: 1,
  is_published: false,
  is_active: true,
  category: { id: 3, name: "SSC" },
  created_by: { id: 7, name: "teacher@example.test" },
};
const draft = () => ({
  test_series: 5,
  text: "Which is prime?",
  answer_type: "single",
  marks: "2.00",
  negative_marks: "0.50",
  explanation: "2 is prime.",
  order: 0,
  options: [
    { id: 11, text: "2", is_correct: true, order: 0 },
    { id: 12, text: "4", is_correct: false, order: 1 },
  ],
});

function compile(path) {
  return ts.transpileModule(
    readFileSync(new URL(path, import.meta.url), "utf8"),
    {
      fileName: path,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText;
}
function loadService(path, api) {
  const exports = {};
  vm.runInNewContext(compile(path), {
    exports,
    FormData,
    File,
    require(name) {
      if (name === "@/lib/axios") return api;
      if (name === "@/constants/api") return { API };
      if (name === "@/lib/test-series") return { questionPayload };
      if (name === "@/lib/shared-options") return { createSharedOptions };
      if (name === "@/utils/auth") return { getAuthSessionIdSnapshot: () => null };
      throw new Error(name);
    },
  });
  return exports;
}
const plain = (value) => JSON.parse(JSON.stringify(value));

test("module permissions default to denied and Admin retains all actions", () => {
  for (const action of ["create", "read", "update", "delete"]) {
    assert.equal(permitted(null, "test_series", action), false);
    assert.equal(
      permitted({ ...teacher, permissions: {} }, "test_series", action),
      false,
    );
    assert.equal(permitted(admin, "test_series", action), true);
  }
  assert.equal(permitted(teacher, "test_category", "read"), true);
  assert.equal(permitted(teacher, "test_category", "create"), false);
});

test("editing tests requires both permission and ownership, with unknown creators failing closed", () => {
  assert.equal(ownsTest(series, " TEACHER@example.test "), true);
  assert.equal(
    canManageTest(teacher, series, "teacher@example.test", "update"),
    true,
  );
  assert.equal(
    canManageTest(teacher, series, "other@example.test", "update"),
    false,
  );
  assert.equal(
    canManageTest(
      teacher,
      { ...series, created_by: null },
      "teacher@example.test",
      "create",
    ),
    false,
  );
  assert.equal(
    canManageTest(
      { ...teacher, permissions: {} },
      series,
      "teacher@example.test",
      "delete",
    ),
    false,
  );
  assert.equal(
    canManageTest(admin, series, "other@example.test", "delete"),
    true,
  );
});

test("creator ownership uses the user ID returned by permission/me ahead of email display details", () => {
  const account = { ...teacher, id: 7 };
  assert.equal(ownsTest(series, "", 7), true);
  assert.equal(canManageTest(account, series, "", "create"), true);
  assert.equal(canManageTest(account, series, "", "update"), true);
  assert.equal(
    canManageTest(
      { ...account, id: 8 },
      series,
      "teacher@example.test",
      "delete",
    ),
    false,
  );
  assert.equal(
    ownsTest({ ...series, created_by: null }, "teacher@example.test", 7),
    false,
  );
  assert.equal(ownsTest(series, "teacher@example.test", 0), false);
});

test("single-answer and multiple-answer validation reject missing or excess correct options", () => {
  assert.equal(validateQuestion(draft()), null);
  assert.match(
    validateQuestion({
      ...draft(),
      options: draft().options.map((option) => ({
        ...option,
        is_correct: true,
      })),
    }),
    /exactly one/,
  );
  assert.match(
    validateQuestion({
      ...draft(),
      options: draft().options.map((option) => ({
        ...option,
        is_correct: false,
      })),
    }),
    /exactly one/,
  );
  assert.equal(
    validateQuestion({
      ...draft(),
      answer_type: "multiple",
      options: draft().options.map((option) => ({
        ...option,
        is_correct: true,
      })),
    }),
    null,
  );
  assert.match(
    validateQuestion({
      ...draft(),
      answer_type: "multiple",
      options: draft().options.map((option) => ({
        ...option,
        is_correct: false,
      })),
    }),
    /at least one/,
  );
});

test("questions enforce content, option limits, numeric scoring and image limits", () => {
  assert.match(validateQuestion({ ...draft(), text: " " }), /question text/);
  assert.match(
    validateQuestion({ ...draft(), options: [draft().options[0]] }),
    /2 and 10/,
  );
  assert.match(
    validateQuestion({
      ...draft(),
      options: Array.from({ length: 11 }, () => draft().options[0]),
    }),
    /2 and 10/,
  );
  assert.match(
    validateQuestion({
      ...draft(),
      options: [draft().options[0], { text: " ", is_correct: false }],
    }),
    /Each option/,
  );
  for (const marks of ["", "abc", 0, -1])
    assert.match(validateQuestion({ ...draft(), marks }), /Marks/);
  for (const negative_marks of ["", "abc", -1])
    assert.match(
      validateQuestion({ ...draft(), negative_marks }),
      /Negative marks/,
    );
  assert.match(validateQuestion({ ...draft(), order: 0.5 }), /order/);
  assert.equal(
    validateTestImage({ type: "image/png", size: 2 * 1024 * 1024 }),
    null,
  );
  assert.match(
    validateTestImage({ type: "image/png", size: 2 * 1024 * 1024 + 1 }),
    /2 MB/,
  );
  assert.match(
    validateTestImage({ type: "image/webp", size: 10 }),
    /JPG or PNG/,
  );
});

test("JSON option replacements preserve saved IDs, omit removed options and keep existing images", () => {
  const body = questionPayload({
    ...draft(),
    options: [
      {
        ...draft().options[0],
        text: "",
        image: "https://example.test/option.png",
      },
      { text: "New option", is_correct: false, order: 9 },
    ],
  });
  assert.equal(body.options[0].id, 11);
  assert.equal(body.options[1].id, undefined);
  assert.equal(body.options[1].order, 1);
  assert.equal(body.options[0].image, undefined);
  assert.equal(
    body.options.some((option) => option.id === 12),
    false,
  );
  assert.equal(body.negative_marks, "0.50");
});

test("image questions use documented multipart indices without sending existing image URLs", () => {
  const question = new File(["q"], "question.png", { type: "image/png" });
  const option = new File(["o"], "option.png", { type: "image/png" });
  const body = questionPayload({
    ...draft(),
    text: "",
    file: question,
    options: [
      { ...draft().options[0], text: "", file: option },
      draft().options[1],
    ],
  });
  assert.ok(body instanceof FormData);
  assert.equal(body.get("image").name, "question.png");
  assert.equal(body.get("option_image_0").name, "option.png");
  assert.equal(body.has("option_image_1"), false);
  assert.deepEqual(JSON.parse(body.get("options"))[0], {
    id: 11,
    text: "",
    is_correct: true,
    order: 0,
  });
  assert.equal(body.get("test_series"), "5");
});

test("image uploads override the JSON header for both question creation and editing", async () => {
  const calls = [];
  const service = loadService("../src/services/test-series.service.ts", {
    post: async (path, body, config) => calls.push({ path, body, config }),
    patch: async (path, body, config) => calls.push({ path, body, config }),
  });
  const value = {
    ...draft(),
    file: new File(["q"], "q.png", { type: "image/png" }),
  };
  await service.saveQuestion(value);
  await service.saveQuestion(value, 9);
  assert.equal(calls[0].path, "/test-series/questions");
  assert.equal(calls[1].path, "/test-series/questions/9");
  for (const call of calls) {
    assert.ok(call.body instanceof FormData);
    assert.ok(Object.hasOwn(call.config.headers, "Content-Type"));
    assert.equal(call.config.headers["Content-Type"], undefined);
  }
});

test("backend proxy rewrites accept UAT URLs with and without trailing slashes", async () => {
  for (const url of [
    "https://uat-backend.thepolyvalent.in",
    "https://uat-backend.thepolyvalent.in/",
  ]) {
    const exports = {};
    vm.runInNewContext(compile("../next.config.ts"), {
      exports,
      URL,
      process: { env: { BACKEND_URL: url } },
    });
    const rewrites = await exports.default.rewrites();
    assert.equal(
      rewrites[0].destination,
      "https://uat-backend.thepolyvalent.in/v1/api/:path*",
    );
    assert.equal(
      rewrites[1].destination,
      "https://uat-backend.thepolyvalent.in/media/:path*",
    );
  }
});

test("test listing sends bounded backend pagination, filters and cancellation", async () => {
  const controller = new AbortController();
  const service = loadService("../src/services/test-series.service.ts", {
    get: async (path, config) => {
      assert.equal(path, "/test-series/series");
      assert.deepEqual(plain(config.params), {
        page: 2,
        per_page: 10,
        sort: "-id",
        filter: "category:eq:3,is_published:eq:true",
      });
      assert.equal(config.signal, controller.signal);
      return {
        data: {
          data: [series],
          info: {
            page: 2,
            per_page: 10,
            more_records: false,
            total_records: 11,
          },
        },
      };
    },
  });
  const page = await service.getTestPage(
    "series",
    { page: 2, filter: "category:eq:3,is_published:eq:true" },
    controller.signal,
  );
  assert.equal(page.info.total_records, 11);
  assert.equal(page.data[0], series);
  assert.throws(
    () => service.testFilter("name", "SSC,category:eq:1"),
    /commas or colons/,
  );
});

test("category choices use one complete-options request and mutations use the correct methods", async () => {
  const calls = [];
  const service = loadService("../src/services/test-series.service.ts", {
    get: async (path, config) => {
      calls.push({ path, params: config.params });
      return { data: { data: [{ id: 1, name: "SSC", is_active: true }, { id: 2, name: "Banking", is_active: true }] } };
    },
    post: async (path, body) => {
      calls.push({ method: "POST", path, body });
    },
    patch: async (path, body, config) => {
      calls.push({ method: "PATCH", path, body, config });
    },
    delete: async (path) => {
      calls.push({ method: "DELETE", path });
    },
  });
  assert.equal((await service.getActiveTestCategories()).length, 2);
  assert.equal(calls[0].path, API.TEST_OPTIONS);
  assert.equal(calls[0].params.kind, "categories");
  assert.equal(calls[0].params.active_only, true);
  await service.saveTestRecord("series", {
    category: 3,
    name: "SSC Mock 1",
    is_published: false,
  });
  await service.saveTestRecord("series", { is_published: true }, 5);
  await service.saveQuestion(draft(), 9);
  await service.deleteTestRecord("series", 5);
  assert.equal(calls[1].path, "/test-series/series");
  assert.equal(calls[2].path, "/test-series/series/5");
  assert.equal(calls[3].path, "/test-series/questions/9");
  assert.equal(calls[4].method, "DELETE");
  await assert.rejects(
    service.deleteTestRecord("questions", NaN),
    /Invalid record/,
  );
});

test("permission cache uses ETags, shares simultaneous requests and isolates sessions", async () => {
  const calls = [];
  const service = loadService("../src/services/permission.service.ts", {
    get: async (path, config) => {
      calls.push({ path, config });
      if (config?.headers?.["If-None-Match"] === "etag-1")
        return { status: 304, headers: {}, data: undefined };
      return {
        status: 200,
        headers: { etag: "etag-1" },
        data: { data: teacher },
      };
    },
  });
  const values = await Promise.all([
    service.getMyPermissions("teacher-session"),
    service.getMyPermissions("teacher-session"),
  ]);
  assert.equal(calls.length, 1);
  assert.equal(values[0], teacher);
  assert.equal(await service.getMyPermissions("teacher-session"), teacher);
  assert.equal(calls[1].config.headers["If-None-Match"], "etag-1");
  assert.equal(calls[1].config.validateStatus(304), true);
  assert.equal(calls[1].config.validateStatus(403), false);
  await service.getMyPermissions("other-session");
  assert.equal(calls[2].config.headers, undefined);
});

test("matrix writes contain only documented access flags and preserve omitted modules", async () => {
  let sent;
  const service = loadService("../src/services/permission.service.ts", {
    put: async (path, body) => {
      sent = { path, body: plain(body) };
    },
  });
  await service.savePermissionMatrix("Teacher", [
    {
      module: "test_series",
      name: "Tests",
      id: 4,
      can_create: true,
      can_read: true,
      can_update: false,
      can_delete: false,
    },
  ]);
  assert.deepEqual(sent, {
    path: "/permission/matrix/Teacher",
    body: {
      permissions: [
        {
          module: "test_series",
          can_create: true,
          can_read: true,
          can_update: false,
          can_delete: false,
        },
      ],
    },
  });
});

function detailComponents() {
  const exports = {};
  vm.runInNewContext(
    compile("../src/components/test-series/SeriesDetail.tsx"),
    {
      exports,
      require(name) {
        if (name === "react") return React;
        if (name === "react/jsx-runtime") return jsxRuntime;
        if (name === "@/lib/test-series") return { canManageTest, ownsTest };
        if (name === "./QuestionEditor")
          return {
            QuestionImage: function MockImage() {
              return null;
            },
          };
        if (name === "./TestUI")
          return {
            card: "card",
            Flag: function MockFlag({ children }) {
              return React.createElement("span", null, children);
            },
          };
        if (
          [
            "@/components/common/BackLink",
            "@/services/test-series.service",
            "@/lib/notifications",
            "./PermissionsProvider",
            "./SeriesForm",
            "./StudentTests",
            "./Leaderboard",
            "./AttemptButton",
            "./TestEngagement",
            "./TestCreator",
            "./TestFeedback",
          ].includes(name)
        )
          return {};
        throw new Error(name);
      },
    },
  );
  return exports;
}

test("test preview and non-owner views never render correct-answer labels or explanations", () => {
  const { QuestionCard } = detailComponents();
  const question = {
    id: 9,
    ...draft(),
    options: draft().options,
    explanation: "Private explanation",
  };
  const hidden = renderToStaticMarkup(
    React.createElement(QuestionCard, { question, showAnswers: false }),
  );
  assert.doesNotMatch(hidden, /Correct|Private explanation/);
  const visible = renderToStaticMarkup(
    React.createElement(QuestionCard, { question, showAnswers: true }),
  );
  assert.match(visible, /Correct/);
  assert.match(visible, /Private explanation/);
});

test("subcategory ownership uses user IDs and the new module permission", () => {
  const own = { id: 13, created_by: { id: 7 } };
  const teacherAccount = {
    ...teacher,
    id: 7,
    permissions: {
      test_sub_category: { read: true, update: true, delete: true },
    },
  };
  assert.equal(canManageSubCategory(teacherAccount, own, "update"), true);
  assert.equal(
    canManageSubCategory(
      teacherAccount,
      { ...own, created_by: { id: 8 } },
      "update",
    ),
    false,
  );
  assert.equal(
    canManageSubCategory({ ...teacherAccount, id: undefined }, own, "delete"),
    false,
  );
  assert.equal(
    canManageSubCategory({ ...teacherAccount, permissions: {} }, own, "update"),
    false,
  );
  assert.equal(canManageSubCategory(admin, own, "delete"), true);
});

test("subcategory dropdowns request complete options once with owner, category and cancellation", async () => {
  const queries = [];
  const controller = new AbortController();
  const child = { id: 13, name: "SSC Pre 2027", category: { id: 3, name: "SSC" }, is_active: true, created_by: { id: 7 } };
  const service = loadService("../src/services/test-series.service.ts", {
    get: async (path, config) => {
      assert.equal(path, API.TEST_OPTIONS);
      assert.equal(config.baseURL, "");
      assert.equal(config.signal, controller.signal);
      queries.push(plain(config.params));
      return { data: { data: [child, { ...child, id: 99, created_by: { id: 99 } }, { ...child, id: 14 }] } };
    },
  });
  const records = await service.getTestSubCategories({ ownerId: 7, categoryId: 3, activeOnly: true }, controller.signal);
  assert.deepEqual(plain(records.map((item) => item.id)), [13, 14]);
  assert.deepEqual(queries, [{ kind: "sub-categories", owner_id: 7, category_id: 3, active_only: true }]);
  await assert.rejects(service.getTestSubCategories({ ownerId: 0 }), /Invalid record ID/);
  assert.equal(queries.length, 1);
});

test("subcategory mutations use their own endpoints and preserve backend deletion errors", async () => {
  const writes = [];
  const service = loadService("../src/services/test-series.service.ts", {
    post: async (path, payload) => {
      writes.push([path, payload]);
    },
    patch: async (path, payload) => {
      writes.push([path, payload]);
    },
    delete: async () => {
      throw new Error(
        "Sub category has test series. Delete or move them first.",
      );
    },
  });
  await service.saveTestRecord("sub-categories", {
    category: 3,
    name: "SSC Pre 2027",
    order: 0,
  });
  await service.saveTestRecord("sub-categories", { name: "SSC Pre 2028" }, 13);
  assert.equal(writes[0][0], "/test-series/sub-categories");
  assert.equal(writes[1][0], "/test-series/sub-categories/13");
  await assert.rejects(
    service.deleteTestRecord("sub-categories", 13),
    /Sub category has test series/,
  );
});

test("server dropdown collection stops at totals even when more_records stays true", async () => {
  let reads = 0;
  const records = await collectAllOptions(async (page) => {
    reads++;
    return { data: [{ id: 13 }], info: { page, total_records: 1, more_records: true } };
  });
  assert.equal(records.length, 1);
  assert.equal(reads, 1);
});

test("server dropdown collection rejects repeated pages", async () => {
  let reads = 0;
  await assert.rejects(collectAllOptions(async (page) => {
    reads++;
    return { data: [{ id: 13 }], info: { page, more_records: true } };
  }), /repeated a page/);
  assert.equal(reads, 2);
});

test("server dropdown collection detects ignored page parameters and stops on cancellation", async () => {
  let reads = 0;
  await assert.rejects(collectAllOptions(async () => {
    reads++;
    return { data: [{ id: reads }], info: { page: 1, more_records: true } };
  }), /wrong page/);
  assert.equal(reads, 2);
  const controller = new AbortController();
  await assert.rejects(collectAllOptions(async () => {
    reads++; controller.abort();
    return { data: [{ id: reads }], info: { page: 1, more_records: true } };
  }, controller.signal), /abort/i);
  assert.equal(reads, 3);
});

test("catalog filters use documented fields and sort values and reject injected IDs", () => {
  assert.deepEqual(
    catalogHelpers.testCatalogConditions({
      category: "3",
      subCategory: "13",
      activity: "is_saved",
      sort: "-id",
    }),
    ["category:eq:3", "sub_category:eq:13", "is_saved:eq:true"],
  );
  for (const activity of ["is_saved", "is_liked", "is_attempted"])
    assert.deepEqual(
      catalogHelpers.testCatalogConditions({
        ...catalogHelpers.defaultTestFilters,
        activity,
      }),
      [`${activity}:eq:true`],
    );
  for (const value of [
    "3,is_active:eq:false",
    "-1",
    "1.5",
    "0",
    ["3"],
    undefined,
  ])
    assert.equal(catalogHelpers.parseTestFilterId(value), "");
  assert.equal(
    catalogHelpers.testCatalogSort("-average_rating,id"),
    "-average_rating,id",
  );
  assert.equal(catalogHelpers.testCatalogSort("-explanation"), "-id");
});


test("server collection loads known remaining pages in bounded batches", async () => {
  const pages = [];
  let active = 0, concurrent = 0;
  const records = await collectAllOptions(async (page) => {
    pages.push(page); active++; concurrent = Math.max(concurrent, active);
    await new Promise((resolve) => setImmediate(resolve)); active--;
    return { data: [0, 1].map((index) => ({ id: (page - 1) * 2 + index + 1 })),
      info: { page, per_page: 2, total_records: 8, more_records: page < 4 } };
  });
  assert.deepEqual(Array.from(records, (item) => item.id), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(pages, [1, 2, 3, 4]);
  assert.equal(concurrent, 3);
});
