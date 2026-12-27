import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as catalogHelpers from "../src/lib/test-catalog.ts";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { API } from "../src/constants/api.ts";
import { permitted, ownsTest } from "../src/lib/test-series.ts";
import * as attemptHelpers from "../src/lib/test-attempt.ts";
import * as examHelpers from "../src/lib/exam-session.ts";
import { examBrowser } from "./helpers/exam-browser.mjs";

const student = {
  id: 8,
  profile_type: "Student",
  is_admin: false,
  permissions: {
    test_series: { read: true, create: true },
    test_attempt: { create: true, read: true, update: true },
  },
};
const series = {
  id: 5,
  name: "Published Math",
  category: { id: 3, name: "Math" },
  question_count: 1,
  duration_minutes: 30,
  is_published: true,
  is_active: true,
};
const question = {
  id: 9,
  text: "Which are prime?",
  answer_type: "multiple",
  image: null,
  order: 0,
  marks: "3.00",
  negative_marks: "1.00",
  selected_options: [11],
  explanation: "PRIVATE EXPLANATION",
  options: [
    { id: 11, text: "2", image: null, is_correct: true },
    { id: 12, text: "4", image: null, is_correct: false },
    { id: 13, text: "7", image: null, is_correct: true },
  ],
};
const attempt = {
  id: 340,
  test_series: { id: 5, name: series.name },
  user: { id: 8, name: "Student" },
  status: "in_progress",
  remaining_seconds: 120,
  ends_at: "2026-12-07T12:00:00Z",
  duration_minutes: 30,
  score: null,
  total_marks: null,
  correct_count: null,
  wrong_count: null,
  skipped_count: null,
  questions: [question],
};
const finished = {
  ...attempt,
  status: "time_up",
  remaining_seconds: null,
  score: "-1.00",
  total_marks: "3.00",
  correct_count: 0,
  wrong_count: 1,
  skipped_count: 0,
  rank: 2,
  total_ranked: 3,
  questions: [{ ...question, result: "wrong", marks_awarded: "-1.00" }],
};
const compiled = new Map();
function code(path) {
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
const plain = (value) => JSON.parse(JSON.stringify(value));
function service(api) {
  const exports = {};
  vm.runInNewContext(code("../src/services/test-attempt.service.ts"), {
    exports,
    Error,
    require(name) {
      if (name === "@/lib/axios") return api;
      if (name === "@/constants/api") return { API };
      throw new Error(name);
    },
  });
  return exports;
}
test("start and resume use the test ID, then a finished-attempt conflict opens the result by attempt ID", async () => {
  const calls = [];
  let conflict = false;
  const api = service({
    post: async (path, body, config) => {
      calls.push({ path, body: plain(body) });
      assert.equal(config.validateStatus(409), true);
      assert.equal(config.validateStatus(403), false);
      return conflict
        ? { status: 409, data: { error: "You have already attempted this test.", attempt_id: 340 } }
        : { status: 201, data: { data: attempt } };
    },
    get: async (path) => {
      calls.push({ path });
      return { data: { data: finished } };
    },
  });
  assert.equal((await api.startAttempt(5)).id, 340);
  conflict = true;
  assert.equal((await api.startAttempt(5)).score, "-1.00");
  assert.deepEqual(calls, [
    { path: "/test-series/attempts", body: { test_series: 5 } },
    { path: "/test-series/attempts", body: { test_series: 5 } },
    { path: "/test-series/attempts/340" },
  ]);
});
test("answers PATCH the attempt ID with question and selected option IDs, including clearing", async () => {
  const calls = [];
  const api = service({
    patch: async (path, body) => {
      calls.push({ path, body: plain(body) });
      return { data: { status: "saved", remaining_seconds: 93 } };
    },
  });
  assert.equal(
    (await api.saveAttemptAnswer(340, 9, [11, 13, 11])).remaining_seconds,
    93,
  );
  await api.saveAttemptAnswer(340, 9, []);
  assert.deepEqual(calls, [
    {
      path: "/test-series/attempts/340",
      body: { question: 9, options: [11, 13] },
    },
    { path: "/test-series/attempts/340", body: { question: 9, options: [] } },
  ]);
  await assert.rejects(api.saveAttemptAnswer(0, 9, []), /Invalid/);
});

test("a modern re-attempt creates a fresh attempt while a concurrent-start conflict preserves the backend message", async () => {
  const calls = [];
  const repeated = { ...attempt, id: 341, attempt_number: 2, is_first_attempt: false, already_attempted: true, questions: [{ ...question, selected_options: [] }] };
  const api = service({ post: async (path, body) => { calls.push([path, plain(body)]); return { status: 201, data: { data: repeated } }; } });
  const result = await api.startAttempt(5);
  assert.equal(result.id, 341);
  assert.equal(result.attempt_number, 2);
  assert.deepEqual(result.questions[0].selected_options, []);
  assert.equal(attemptHelpers.isReattempt(result), true);
  assert.deepEqual(calls, [["/test-series/attempts", { test_series: 5 }]]);
  const conflict = service({ post: async () => ({ status: 409, data: { error: "Could not start the test, please try again." } }) });
  await assert.rejects(conflict.startAttempt(5), /Could not start the test, please try again/);
});
test("submission preserves server scores, and my attempts never fall back to an unfiltered scorecard", async () => {
  let query;
  const api = service({
    post: async (path) => {
      assert.equal(path, "/test-series/attempts/340/submit");
      return { data: { data: finished } };
    },
    get: async (_path, config) => {
      query = plain(config.params);
      return {
        data: { data: [finished], info: { page: 2, more_records: false } },
      };
    },
  });
  assert.equal((await api.submitAttempt(340)).score, "-1.00");
  await api.getMyAttemptPage(8, 2);
  assert.deepEqual(query, {
    page: 2,
    per_page: 10,
    sort: "-id",
    filter: "user:eq:8",
  });
  await assert.rejects(api.getMyAttemptPage(undefined), /Invalid/);
  const wrongOwner = service({
    get: async () => ({
      data: { data: [{ ...finished, user: { id: 22 } }], info: {} },
    }),
  });
  await assert.rejects(wrongOwner.getMyAttemptPage(8), /own test attempts/);
});
test("timed attempt responses require an authoritative timer and reject malformed questions", async () => {
  const api = (record) =>
    service({ get: async () => ({ data: { data: record } }) });
  await assert.rejects(
    api({ ...attempt, remaining_seconds: undefined }).getAttempt(340),
    /remaining test time/,
  );
  await assert.rejects(
    api({
      ...attempt,
      questions: [{ ...question, selected_options: undefined }],
    }).getAttempt(340),
    /incomplete question/,
  );
  assert.equal(
    (
      await api({
        ...attempt,
        ends_at: null,
        remaining_seconds: null,
      }).getAttempt(340)
    ).remaining_seconds,
    null,
  );
});
test("the countdown follows elapsed wall time, handles unlimited tests, and selection respects answer type", () => {
  assert.equal(attemptHelpers.secondsRemaining(120, 1000, 61000), 60);
  assert.equal(attemptHelpers.secondsRemaining(120, 1000, 200000), 0);
  assert.equal(attemptHelpers.secondsRemaining(null, 1000, 200000), null);
  assert.equal(attemptHelpers.formatRemaining(3661), "1:01:01");
  assert.deepEqual(attemptHelpers.nextSelection(question, [11], 13), [11, 13]);
  assert.deepEqual(attemptHelpers.nextSelection(question, [11, 13], 11), [13]);
  assert.deepEqual(
    attemptHelpers.nextSelection(
      { ...question, answer_type: "single" },
      [11],
      12,
    ),
    [12],
  );
  assert.throws(
    () => attemptHelpers.nextSelection(question, [], 99),
    /does not belong/,
  );
});
test("submission waits for the active answer save and repeated submit calls make one request", async () => {
  const calls = [];
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const writer = attemptHelpers.createAttemptWriter({
    save: async () => {
      calls.push("save");
      await pending;
      return { status: "saved", remaining_seconds: 0 };
    },
    submit: async () => {
      calls.push("submit");
      return finished;
    },
  });
  const saving = writer.save(340, 9, [11]);
  const first = writer.submit(340);
  const second = writer.submit(340);
  assert.deepEqual(calls, ["save"]);
  await assert.rejects(writer.save(340, 9, [13]), /Wait/);
  release();
  await Promise.all([saving, first, second]);
  assert.deepEqual(calls, ["save", "submit"]);
});

function find(tree, predicate) {
  if (!tree || typeof tree !== "object") return null;
  if (Array.isArray(tree))
    return tree.map((item) => find(item, predicate)).find(Boolean) ?? null;
  if (predicate(tree)) return tree;
  return find(tree.props?.children, predicate);
}
function harness(
  path,
  {
    api = {},
    props = {},
    list = () => ({ data: [], info: {}, loading: false, error: "" }),
    account = student,
    storage = new Map(),
    exportName = "default",
  } = {},
) {
  const state = [];
  const queued = new Map();
  const timers = new Set();
  const browser = examBrowser({ storage });
  const navigations = [];
  let cursor = 0;
  let clock = 1000;
  const same = (a, b) =>
    !!a &&
    !!b &&
    a.length === b.length &&
    a.every((value, i) => value === b[i]);
  const react = {
    ...React,
    useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot(); },
    useState(initial) {
      const i = cursor++;
      if (!(i in state))
        state[i] = typeof initial === "function" ? initial() : initial;
      return [
        state[i],
        (next) => {
          state[i] = typeof next === "function" ? next(state[i]) : next;
        },
      ];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = { current: initial };
      return state[i];
    },
    useCallback(callback, deps) {
      const i = cursor++;
      if (!state[i] || !same(state[i].deps, deps))
        state[i] = { deps, callback };
      return state[i].callback;
    },
    useEffect(effect, deps) {
      const i = cursor++;
      if (!state[i] || !same(state[i].deps, deps)) {
        const cleanup = state[i]?.cleanup;
        state[i] = { deps, cleanup };
        queued.set(i, effect);
      }
    },
  };
  const exports = {};
  const Link = ({ children, ...props }) =>
    React.createElement("a", props, children);
  const UI = {
    card: "card",
    primary: "primary",
    secondary: "secondary",
    input: "input",
    TestModal: ({ children }) =>
      React.createElement("div", { role: "dialog" }, children),
    Pagination: () => null,
    Flag: ({ children }) => React.createElement("span", null, children),
    ErrorNote: ({ message }) =>
      message ? React.createElement("p", { role: "alert" }, message) : null,
    errorText: (error) => error.message,
    useTestList: list,
  };
  const loaded = new Map();
  const context = {
    Error,
    AbortController,
    Date: class extends Date {
      static now() {
        return clock;
      }
    },
    window: {
      ...browser.window,
      setInterval(fn) {
        timers.add(fn);
        return fn;
      },
      clearInterval(fn) {
        timers.delete(fn);
      },
    },
    document: browser.document,
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "@/components/common/AccountActions") return () => null;
      if (name === "./TestEngagement" || name === "./ResultExtras") return () => null;
      if (name === "./TestCreator") return () => null;
      if (name === "./TestFeedback") return { FeedbackButton: () => null, SeriesFeedbackButton: () => null };
      if (name === "./AttemptResult.module.css") return { __esModule: true, default: { enter: "result-enter", medal: "result-medal", scoreBar: "result-score", celebration: "result-celebration", confetti: "result-confetti" } };
      if (name === "react-icons/fi") return new Proxy({}, { get: () => () => null });
      if (name === "@/lib/test-catalog") return catalogHelpers;
      if (name === "./TestCatalogFilters") return "catalog-filters";
      if (name === "./SubCategoryForm") return "subcategory-form";
      if (name === "next/link") return Link;
      if (name === "@/components/common/BackLink") return Link;
      if (name === "next/navigation")
        return {
          useRouter: () => ({ push: (path) => navigations.push(path) }),
        };
      if (name === "@/lib/test-attempt") return attemptHelpers;
      if (name === "@/lib/test-series") return { ownsTest };
      if (name === "@/lib/exam-session") return examHelpers;
      if (name === "@/lib/exam-focus") {
        if (!loaded.has(name)) {
          const exports = {};
          vm.runInNewContext(code("../src/lib/exam-focus.ts"), { ...context, exports });
          loaded.set(name, exports);
        }
        return loaded.get(name);
      }
      if (name === "./ExamWorkspace" || name === "./AttemptResult" || name === "./FullscreenGate") {
        if (!loaded.has(name)) {
          const exports = {};
          vm.runInNewContext(
            code(`../src/components/test-series/${name.slice(2)}.tsx`),
            { ...context, exports },
          );
          loaded.set(name, exports);
        }
        return loaded.get(name);
      }
      if (name === "@/services/test-attempt.service")
        return {
          getAttempt: async () => attempt,
          saveAttemptAnswer: async () => ({
            status: "saved",
            remaining_seconds: 90,
          }),
          submitAttempt: async () => finished,
          ...api,
        };
      if (name === "@/services/test-series.service")
        return {
          getTestRecord: async () => series,
          testFilter: (field, query) =>
            query ? `${field}:contains:${query}` : "",
          ...api,
        };
      if (name === "./PermissionsProvider")
        return {
          ModuleGate: "module-gate",
          usePermissions: () => ({
            account,
            can: (module, action) => permitted(account, module, action),
          }),
        };
      if (name === "./TestUI") return UI;
      if (name === "./QuestionEditor") return { QuestionImage: () => null };
      if (name === "./Leaderboard") return () => null;
      if (name === "./AttemptButton")
        return function MockAttemptButton() {
          return React.createElement("button", null, "Attempt test");
        };
      throw new Error(name);
    },
  };
  vm.runInNewContext(code(path), { ...context, exports });
  let tree;
  const render = (component = exports[exportName]) => {
    cursor = 0;
    tree = component(props);
    if (tree?.type === "module-gate")
      tree = tree.props.children.type(tree.props.children.props);
    if (typeof tree?.type === "function" && tree.type.name === "Catalog")
      tree = tree.type(tree.props);
    for (const view of loaded.values())
      if (tree?.type === view.default) tree = tree.type(tree.props);
    return tree;
  };
  return {
    exports,
    navigations,
    storage,
    browser,
    render,
    html() {
      return renderToStaticMarkup(render());
    },
    async settle() {
      for (let i = 0; i < 8; i += 1) {
        render();
        const effects = [...queued];
        queued.clear();
        if (!effects.length) {
          await new Promise((resolve) => setImmediate(resolve));
          return render();
        }
        for (const [key, effect] of effects) {
          state[key].cleanup?.();
          state[key].cleanup = effect();
        }
        await new Promise((resolve) => setImmediate(resolve));
      }
      return render();
    },
    async tick(seconds) {
      clock += seconds * 1000;
      timers.forEach((fn) => fn());
      return this.settle();
    },
  };
}

test("the student catalog includes inactive published tests, hides drafts and exposes no management controls", () => {
  let query;
  const view = harness("../src/components/test-series/StudentTests.tsx", {
    list: (_kind, value) => {
      query = value;
      return {
        data: [
          series,
          { ...series, id: 7, name: "Inactive Math", is_active: false },
          { ...series, id: 6, name: "DRAFT HIDDEN", is_published: false },
        ],
        info: {},
        loading: false,
        error: "",
      };
    },
  });
  const html = view.html();
  assert.equal(query.filter, "is_published:eq:true");
  assert.equal(query.per_page, 10);
  assert.match(html, /Published Math|Attempt test/);
  assert.match(html, /Inactive Math/);
  assert.match(html, />Inactive</);
  assert.doesNotMatch(html, /DRAFT HIDDEN|Create test|Add test|Edit test/);
});

test("a teacher profile lists only that teacher's published tests and retains the owner filter for search and pagination", () => {
  const queries = [];
  const owner = { id: 24, first_name: "Asha", last_name: "Singh", profile_type: "Teacher" };
  const view = harness("../src/components/test-series/StudentTests.tsx", {
    exportName: "TeacherPublishedTests",
    props: { teacherId: 24, teacherName: "Asha Singh" },
    list: (kind, query, enabled) => {
      assert.equal(kind, "series");
      assert.equal(enabled, true);
      queries.push(plain(query));
      return {
        data: [
          { ...series, name: "Asha Physics", created_by: owner },
          { ...series, id: 6, name: "Asha inactive test", is_active: false, created_by: owner },
          { ...series, id: 7, name: "DRAFT PRIVATE", is_published: false, created_by: owner },
          { ...series, id: 8, name: "OTHER TEACHER", created_by: { id: 25 } },
          { ...series, id: 9, name: "UNKNOWN CREATOR", created_by: null },
        ],
        info: { page: query.page, per_page: 10, total_records: 22, more_records: query.page < 3 },
        loading: false,
        error: "",
      };
    },
  });
  const markup = view.html();
  assert.match(markup, /Published tests by Asha Singh/);
  assert.match(markup, /Asha Physics/);
  assert.match(markup, /Asha inactive test/);
  assert.match(markup, />Inactive</);
  assert.doesNotMatch(markup, /DRAFT PRIVATE|OTHER TEACHER|UNKNOWN CREATOR|Edit test|Delete test|Create test/);
  assert.deepEqual(queries.at(-1), { page: 1, per_page: 10, sort: "-id", filter: "is_published:eq:true,created_by:eq:24" });
  const pagination = find(view.render(), (node) => node.props?.onPage);
  assert.equal(pagination.props.info.total_records, 22);
  pagination.props.onPage(3);
  view.render();
  assert.equal(queries.at(-1).page, 3);
  assert.equal(queries.at(-1).filter, "is_published:eq:true,created_by:eq:24");
  find(view.render(), (node) => node.type === "input" && node.props.type === "search").props.onChange({ target: { value: "Physics" } });
  find(view.render(), (node) => node.type === "form").props.onSubmit({ preventDefault() {} });
  view.render();
  assert.deepEqual(queries.at(-1), { page: 1, per_page: 10, sort: "-id", filter: "is_published:eq:true,created_by:eq:24,name:contains:Physics" });
  find(view.render(), (node) => node.props?.onPage).props.onPage(2);
  view.render();
  assert.equal(queries.at(-1).page, 2);
  assert.match(queries.at(-1).filter, /created_by:eq:24,name:contains:Physics/);
});

test("teacher tests never request an unfiltered list for invalid IDs or missing read access", () => {
  for (const [teacherId, account] of [
    [0, student], [undefined, student], [-1, student], [NaN, student], [1.5, student],
    [24, { ...student, permissions: {} }], [24, null],
  ]) {
    let calls = 0;
    const view = harness("../src/components/test-series/StudentTests.tsx", {
      exportName: "TeacherPublishedTests", props: { teacherId, teacherName: "Asha" }, account,
      list: () => { calls += 1; throw new Error("Unexpected request"); },
    });
    assert.equal(view.html(), "");
    assert.equal(calls, 0);
  }
});

test("teacher test loading, empty results, errors and retry stay inside the profile section", () => {
  let state = { data: [], info: {}, loading: true, error: "" };
  let retries = 0;
  const view = harness("../src/components/test-series/StudentTests.tsx", {
    exportName: "TeacherPublishedTests", props: { teacherId: 24, teacherName: "Asha" },
    list: () => ({ ...state, refresh: () => { retries += 1; } }),
  });
  assert.match(view.html(), /Loading tests/);
  state = { ...state, loading: false };
  assert.match(view.html(), /hasn&#x27;t published any tests yet/);
  state = { ...state, error: "Cannot load this teacher's tests" };
  assert.match(view.html(), /Cannot load this teacher/);
  assert.doesNotMatch(view.html(), /hasn&#x27;t published/);
  find(view.render(), (node) => node.type === "button" && node.props.children === "Try again").props.onClick();
  assert.equal(retries, 1);
});

test("inactive tests disable attempts and cannot open the start confirmation or call the API", () => {
  let calls = 0;
  const view = harness("../src/components/test-series/AttemptButton.tsx", {
    props: { series: { ...series, is_active: false } },
    api: { startAttempt: async () => { calls += 1; return attempt; } },
  });
  const button = find(view.render(), (node) => node.type === "button");
  assert.equal(button.props.disabled, true);
  button.props.onClick();
  assert.match(view.html(), /This test is inactive and cannot be attempted/);
  assert.doesNotMatch(view.html(), /role="dialog"/);
  assert.equal(calls, 0);
});

test("an open confirmation cannot start or resume a test after the record becomes inactive", () => {
  let calls = 0;
  const props = { series };
  const view = harness("../src/components/test-series/AttemptButton.tsx", {
    props,
    api: { startAttempt: async () => { calls += 1; return attempt; } },
  });
  find(view.render(), (node) => node.type === "button").props.onClick();
  props.series = { ...series, is_active: false };
  const confirm = find(view.render(), (node) => node.type === "button" && node.props.children === "Start / resume test");
  assert.equal(confirm.props.disabled, true);
  confirm.props.onClick();
  assert.equal(calls, 0);
  assert.deepEqual(view.navigations, []);
});

test("students can view an inactive published test overview while drafts remain hidden", async () => {
  for (const published of [true, false]) {
    const view = harness("../src/components/test-series/StudentTests.tsx", {
      exportName: "StudentTestOverview",
      props: { id: 5 },
      api: { getTestRecord: async () => ({ ...series, is_active: false, is_published: published }) },
    });
    await view.settle();
    const html = view.html();
    if (published) {
      assert.match(html, /Published Math/);
      assert.match(html, />Inactive</);
      assert.doesNotMatch(html, /not publicly available/);
    } else {
      assert.match(html, /not publicly available/);
      assert.doesNotMatch(html, /Published Math/);
    }
  }
});

test("a direct unfinished-attempt link checks the series status and blocks inactive or unpublished tests", async () => {
  for (const state of [{ is_active: false }, { is_published: false }]) {
    let writes = 0;
    const reads = [];
    const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
      props: { id: 340 },
      api: {
        getTestRecord: async (kind, id) => { reads.push([kind, id]); return { ...series, ...state }; },
        saveAttemptAnswer: async () => { writes += 1; },
        submitAttempt: async () => { writes += 1; },
      },
    });
    await view.settle();
    await view.tick(200);
    assert.deepEqual(reads, [["series", 5]]);
    const html = view.html();
    assert.match(html, /inactive and cannot be attempted|not publicly available/);
    assert.doesNotMatch(html, /Which are prime|type="checkbox"|Submit test/);
    assert.match(html, /href="\/student\/test-series"/);
    assert.equal(writes, 0);
  }
});

test("completed attempt results remain readable even when the test is inactive or inaccessible", async () => {
  let seriesReads = 0;
  const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
    props: { id: 340 },
    api: {
      getAttempt: async () => finished,
      getTestRecord: async () => { seriesReads += 1; throw Error("Inactive test"); },
    },
  });
  await view.settle();
  assert.match(view.html(), /-1.00/);
  assert.doesNotMatch(view.html(), /result-celebration/);
  assert.equal(seriesReads, 0);
});
test("starting from a public test opens the returned attempt ID and repeated clicks cannot start twice", async () => {
  let calls = 0;
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const view = harness("../src/components/test-series/AttemptButton.tsx", {
    props: { series },
    api: {
      startAttempt: async () => {
        calls += 1;
        await pending;
        return attempt;
      },
    },
  });
  find(view.render(), (node) => node.type === "button").props.onClick();
  const button = find(
    view.render(),
    (node) =>
      node.type === "button" && node.props.children === "Start / resume test",
  );
  button.props.onClick();
  button.props.onClick();
  await view.settle();
  assert.equal(calls, 1);
  release();
  await view.settle();
  assert.deepEqual(view.navigations, ["/student/test-series/attempts/340"]);
});

test("an already-attempted response shows the message and a View result action for students and teachers", async () => {
  for (const role of ["Student", "Teacher"]) {
    let starts = 0;
    const api = service({
      post: async () => { starts += 1; return { status: 409, data: { error: "You have already attempted this test.", attempt_id: 13 } }; },
      get: async (path) => { assert.equal(path, "/test-series/attempts/13"); return { data: { data: { ...finished, id: 13 } } }; },
    });
    const view = harness("../src/components/test-series/AttemptButton.tsx", {
      account: { ...student, profile_type: role },
      props: { series: { ...series, created_by: { id: 99 } } },
      api: { startAttempt: api.startAttempt },
    });
    find(view.render(), (node) => node.type === "button").props.onClick();
    find(view.render(), (node) => node.type === "button" && node.props.children === "Start / resume test").props.onClick();
    await view.settle();
    assert.match(view.html(), /You have already attempted this test\./);
    assert.match(view.html(), /View result/);
    assert.doesNotMatch(view.html(), /Your timer starts|Start \/ resume test/);
    assert.deepEqual(view.navigations, []);
    const modal = find(view.render(), (node) => node.props?.title === series.name);
    const result = find(modal, (node) => node.type === "button" && node.props.children === "View result");
    assert.ok(result);
    result.props.onClick();
    const destination = role === "Teacher" ? "/test-series/attempts/13" : "/student/test-series/attempts/13";
    assert.deepEqual(view.navigations, [destination]);
    find(view.render(), (node) => node.type === "button" && node.props.children === "Cancel").props.onClick();
    assert.match(view.html(), /You have already attempted this test\./);
    find(view.render(), (node) => node.type === "button" && node.props.children === "View result").props.onClick();
    assert.equal(starts, 1);
    assert.deepEqual(view.navigations, [destination, destination]);
  }
});

test("a completed attempt for another account does not expose an existing-result action", async () => {
  const view = harness("../src/components/test-series/AttemptButton.tsx", {
    props: { series },
    api: { startAttempt: async () => ({ ...finished, user: { id: 99 } }) },
  });
  find(view.render(), (node) => node.type === "button").props.onClick();
  find(view.render(), (node) => node.type === "button" && node.props.children === "Start / resume test").props.onClick();
  await view.settle();
  assert.match(view.html(), /does not belong to your account/);
  assert.equal(find(view.render(), (node) => node.type === "button" && node.props.children === "View result"), null);
  assert.deepEqual(view.navigations, []);
});
test("resuming restores saved selections without showing answer keys, even if the response includes them", async () => {
  const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
    props: { id: 340 },
  });
  await view.settle();
  const html = view.html();
  assert.match(html, /checked=""/);
  assert.doesNotMatch(html, /PRIVATE EXPLANATION|Correct answer/);
  assert.match(html, /02:00/);
});

test("unsupported or denied fullscreen never starts an attempt; failed API calls release fullscreen", async () => {
  for (const reason of ["unsupported", "denied", "api"]) {
    let starts = 0;
    const view = harness("../src/components/test-series/AttemptButton.tsx", {
      props: { series },
      api: { startAttempt: async () => {
        starts += 1;
        assert.equal(view.browser.document.fullscreenElement, view.browser.document.documentElement);
        throw new Error("Backend unavailable");
      } },
    });
    await view.browser.document.exitFullscreen();
    if (reason === "unsupported") view.browser.document.fullscreenEnabled = false;
    if (reason === "denied") view.browser.document.documentElement.requestFullscreen = async () => { throw new Error("denied"); };
    find(view.render(), (node) => node.type === "button").props.onClick();
    find(view.render(), (node) => node.type === "button" && node.props.children === "Start / resume test").props.onClick();
    await view.settle();
    assert.equal(starts, reason === "api" ? 1 : 0);
    assert.match(view.html(), reason === "api" ? /Backend unavailable/ : reason === "unsupported" ? /cannot run full-screen/ : /Full screen was blocked/);
    assert.equal(view.browser.document.fullscreenElement, null);
    assert.deepEqual(view.navigations, []);
  }
});

test("direct attempts hide questions until fullscreen and focus interruptions block stale answer handlers", async () => {
  let saves = 0;
  const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
    props: { id: 340 },
    api: { saveAttemptAnswer: async () => { saves += 1; return { status: "saved", remaining_seconds: 90 }; } },
  });
  await view.browser.document.exitFullscreen();
  await view.settle();
  assert.match(view.html(), /Full-screen test/);
  assert.doesNotMatch(view.html(), /Which are prime|type="checkbox"/);
  find(view.render(), (node) => node.type === "button").props.onClick();
  await view.settle();
  assert.match(view.html(), /Which are prime/);
  const staleInput = find(view.render(), (node) => node.type === "input");
  view.browser.focus(false);
  staleInput.props.onChange();
  await view.settle();
  assert.equal(saves, 0);
  assert.match(view.html(), /test was locked/);
  assert.doesNotMatch(view.html(), /Which are prime/);
  await view.tick(30);
  assert.match(view.html(), /01:30/);
  view.browser.focus(true);
  await view.settle();
  assert.doesNotMatch(view.html(), /Which are prime/);
  find(view.render(), (node) => node.type === "button").props.onClick();
  await view.settle();
  assert.match(view.html(), /Which are prime/);
  assert.match(view.html(), /checked=""/);
  assert.match(view.html(), /01:30/);
});

test("timer expiry still submits exactly once while a test is locked and releases fullscreen on result", async () => {
  let submits = 0;
  const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
    props: { id: 340 },
    api: { submitAttempt: async () => { submits += 1; return finished; } },
  });
  await view.settle();
  view.browser.visible(false);
  view.browser.focus(false);
  await view.settle();
  assert.doesNotMatch(view.html(), /Which are prime/);
  await view.tick(121);
  assert.equal(submits, 1);
  assert.match(view.html(), /PRIVATE EXPLANATION/);
  assert.equal(view.browser.document.fullscreenElement, null);
  await view.tick(20);
  assert.equal(submits, 1);
});
test("a failed save retains the student's choice, blocks manual submit, and can retry successfully", async () => {
  let failed = true;
  const choices = [];
  const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
    props: { id: 340 },
    api: {
      saveAttemptAnswer: async (_id, questionId, options) => {
        choices.push({ questionId, options });
        if (failed) throw new Error("Network unavailable");
        return { status: "saved", remaining_seconds: 60 };
      },
    },
  });
  await view.settle();
  const inputs = [];
  function collect(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(collect);
    if (node.type === "input") inputs.push(node);
    collect(node.props?.children);
  }
  collect(view.render());
  inputs[2].props.onChange();
  await view.settle();
  assert.match(view.html(), /Answer not saved|Retry saving/);
  const submit = find(
    view.render(),
    (node) => node.type === "button" && node.props.children === "Submit test",
  );
  assert.equal(submit.props.disabled, true);
  failed = false;
  find(
    view.render(),
    (node) => node.type === "button" && node.props.children === "Retry saving",
  ).props.onClick();
  await view.settle();
  assert.equal(choices.length, 2);
  assert.deepEqual(choices[1].options, [11, 13]);
  assert.doesNotMatch(view.html(), /Answer not saved/);
});
test("timer expiry submits once and displays server-calculated results and explanations", async () => {
  let submits = 0;
  const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
    props: { id: 340 },
    api: {
      submitAttempt: async () => {
        submits += 1;
        return finished;
      },
    },
  });
  await view.settle();
  await view.tick(121);
  assert.equal(submits, 1);
  assert.match(view.html(), /PRIVATE EXPLANATION/);
  assert.match(view.html().replace(/<[^>]*>/g, " ").replace(/\s+/g, " "), /-1.00 \/ 3.00/);
  assert.match(view.html(), /result-celebration/);
  assert.match(view.html(), /Correct answer/);
  await view.tick(20);
  assert.equal(submits, 1);
});

test("result summary preserves backend marks and rank while accuracy uses only answered questions", () => {
  const view = harness("../src/components/test-series/AttemptResult.tsx", {
    props: {
      attempt: { ...finished, score: "18.50", total_marks: "60.00", correct_count: 12, wrong_count: 11, skipped_count: 7, rank: 1, total_ranked: 1 },
      index: 0, onGo() {},
    },
  });
  const html = view.html();
  assert.match(html, /18.50/);
  assert.match(html, /60.00/);
  assert.match(html, /52%/);
  assert.match(html, /1 \/ 1/);
  assert.match(html, /href="#answer-review"/);
  assert.match(html, /href="\/student\/test-series"/);
  assert.doesNotMatch(html, /percentile|Passed|Winner|result-celebration/);
});

test("result celebration ends once and does not replay when reviewing another question", () => {
  const props = {
    attempt: { ...finished, questions: [finished.questions[0], { ...finished.questions[0], id: 10 }] },
    index: 0, onGo() {}, celebrate: true,
  };
  const view = harness("../src/components/test-series/AttemptResult.tsx", { props });
  const confetti = find(view.render(), (node) => node.props?.className === "result-celebration");
  assert.ok(confetti);
  assert.equal(confetti.props.children.length, 36);
  const container = {};
  confetti.props.onAnimationEnd({ target: {}, currentTarget: container });
  assert.match(view.html(), /result-celebration/);
  confetti.props.onAnimationEnd({ target: container, currentTarget: container });
  assert.doesNotMatch(view.html(), /result-celebration/);
  props.index = 1;
  assert.doesNotMatch(view.html(), /result-celebration/);
});

test("result summaries handle negative marks, zero totals and missing counts without inventing percentages", () => {
  for (const data of [
    { ...finished },
    { ...finished, score: "0.00", total_marks: "0.00", correct_count: 0, wrong_count: 0 },
    { ...finished, score: null, total_marks: null, correct_count: null, wrong_count: null, rank: null },
  ]) {
    const view = harness("../src/components/test-series/AttemptResult.tsx", { props: { attempt: data, index: 0, onGo() {} } });
    const html = view.html();
    assert.doesNotMatch(html, /NaN|Infinity|width:-/);
    if (data.score === "-1.00") assert.match(html, /-1.00/);
    if (!data.correct_count && !data.wrong_count) assert.doesNotMatch(html, />100%</);
  }
});

test("result question palette and previous/next controls preserve review navigation", () => {
  const positions = [];
  const props = {
    attempt: { ...finished, questions: [finished.questions[0], { ...finished.questions[0], id: 10, result: "correct" }] },
    index: 0, onGo: (position) => positions.push(position),
  };
  const view = harness("../src/components/test-series/AttemptResult.tsx", { props });
  const previous = find(view.render(), (node) => node.type === "button" && node.props.children?.includes?.("Previous"));
  assert.equal(previous.props.disabled, true);
  find(view.render(), (node) => node.props?.["aria-label"] === "Question 2, correct").props.onClick();
  assert.deepEqual(positions, [1]);
  props.index = 1;
  const next = find(view.render(), (node) => node.type === "button" && node.props.children?.includes?.("Next"));
  assert.equal(next.props.disabled, true);
  positions.length = 0;
  find(view.render(), (node) => node.type === "button" && node.props.children?.includes?.("Previous")).props.onClick();
  assert.deepEqual(positions, [0]);
});
test("student attempt screens refuse another user's attempt", async () => {
  const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
    props: { id: 340 },
    api: { getAttempt: async () => ({ ...attempt, user: { id: 99 } }) },
  });
  await view.settle();
  assert.match(view.html(), /only open your own/);
  assert.doesNotMatch(view.html(), /Which are prime/);
});

const teacherTaker = { ...student, profile_type: "Teacher" };

test("re-attempt controls explain ranking and navigate to the new attempt for students and teachers", async () => {
  for (const account of [student, teacherTaker]) {
    const view = harness("../src/components/test-series/AttemptButton.tsx", {
      account,
      props: { series: { ...series, is_attempted: true, my_attempt_count: 1, created_by: { id: 99 } } },
      api: { startAttempt: async () => ({ ...attempt, id: 341, attempt_number: 2, already_attempted: true }) },
    });
    const button = find(view.render(), (node) => node.type === "button");
    assert.equal(button.props.children, "Re-attempt test");
    button.props.onClick();
    assert.match(view.html(), /will not change your leaderboard rank/);
    find(view.render(), (node) => node.type === "button" && node.props.children === "Start / resume test").props.onClick();
    await view.settle();
    assert.deepEqual(view.navigations, [account.profile_type === "Teacher" ? "/test-series/attempts/341" : "/student/test-series/attempts/341"]);
  }
});

test("practice results show the attempt number and remain unranked even if a stale rank is returned", () => {
  const view = harness("../src/components/test-series/AttemptResult.tsx", { props: { attempt: { ...finished, attempt_number: 2, is_first_attempt: false, rank: 1 }, index: 0, onGo() {} } });
  assert.match(view.html(), /Not ranked/);
  assert.match(view.html(), /Attempt 2/);
  assert.match(view.html(), /does not change your first-attempt leaderboard rank/);
});

test("teachers can start another teacher's or admin's published test using the teacher attempt route", async () => {
  for (const creator of [{ id: 22, name: "Other teacher" }, { id: 1, name: "Admin" }]) {
    let starts = 0;
    const view = harness("../src/components/test-series/AttemptButton.tsx", {
      account: teacherTaker,
      props: { series: { ...series, created_by: creator } },
      api: { startAttempt: async (id) => { assert.equal(id, 5); starts += 1; return attempt; } },
    });
    const button = find(view.render(), (node) => node.type === "button");
    assert.equal(button.props.disabled, false);
    button.props.onClick();
    find(view.render(), (node) => node.type === "button" && node.props.children === "Start / resume test").props.onClick();
    await view.settle();
    assert.equal(starts, 1);
    assert.deepEqual(view.navigations, ["/test-series/attempts/340"]);
  }
});

test("teacher attempts respect attempt permissions, publication, availability and creator ownership", () => {
  const other = { ...series, created_by: { id: 22 } };
  for (const variation of [
    { record: { ...other, is_active: false } },
    { record: { ...other, is_published: false } },
    { record: { ...other, created_by: { id: teacherTaker.id } } },
    { record: other, permissions: { create: false, read: true, update: true } },
    { record: other, permissions: { create: true, read: false, update: true } },
    { record: other, permissions: { create: true, read: true, update: false } },
  ]) {
    let starts = 0;
    const view = harness("../src/components/test-series/AttemptButton.tsx", {
      account: variation.permissions ? { ...teacherTaker, permissions: { ...teacherTaker.permissions, test_attempt: variation.permissions } } : teacherTaker,
      props: { series: variation.record },
      api: { startAttempt: async () => { starts += 1; return attempt; } },
    });
    const button = find(view.render(), (node) => node.type === "button");
    assert.equal(button.props.disabled, true);
    button.props.onClick();
    assert.doesNotMatch(view.html(), /role="dialog"/);
    assert.equal(starts, 0);
  }
});

test("teachers resume their own attempts with hidden solutions, submit, and return through teacher result links", async () => {
  let submits = 0;
  const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
    account: teacherTaker,
    props: { id: 340 },
    api: {
      getTestRecord: async () => ({ ...series, created_by: { id: 22 } }),
      submitAttempt: async () => { submits += 1; return finished; },
    },
  });
  await view.settle();
  assert.match(view.html(), /checked=""/);
  assert.match(view.html(), /href="\/test-series\/attempts"/);
  assert.doesNotMatch(view.html(), /PRIVATE EXPLANATION|Correct answer/);
  await view.tick(121);
  assert.equal(submits, 1);
  const html = view.html();
  assert.match(html, /-1.00/);
  assert.match(html, /PRIVATE EXPLANATION/);
  assert.match(html, /result-celebration/);
  assert.match(html, /href="\/test-series"/);
  assert.match(html, /href="\/test-series\/attempts"/);
  assert.doesNotMatch(html, /\/student\/test-series/);
});

test("teacher attempt pages refuse other users' attempts and unfinished attempts on their own created tests", async () => {
  for (const ownCreatedTest of [true, false]) {
    const view = harness("../src/components/test-series/AttemptPlayer.tsx", {
      account: teacherTaker,
      props: { id: 340 },
      api: {
        getAttempt: async () => ownCreatedTest ? attempt : { ...attempt, user: { id: 99 } },
        getTestRecord: async () => ({ ...series, created_by: { id: teacherTaker.id } }),
      },
    });
    await view.settle();
    assert.match(view.html(), ownCreatedTest ? /preview tests you created/ : /only open your own/);
    assert.doesNotMatch(view.html(), /Which are prime/);
  }
});

test("teacher My attempts uses the signed-in ID and teacher routes for results and catalog navigation", async () => {
  const calls = [];
  const view = harness("../src/components/test-series/MyAttempts.tsx", {
    account: teacherTaker,
    api: { getMyAttemptPage: async (id, page) => { calls.push([id, page]); return { data: [finished], info: { page: 1, per_page: 10, more_records: false, total_records: 1 } }; } },
  });
  await view.settle();
  assert.deepEqual(calls, [[teacherTaker.id, 1]]);
  assert.match(view.html(), /href="\/test-series\/attempts\/340"/);
  assert.match(view.html(), /href="\/test-series"/);
  assert.doesNotMatch(view.html(), /\/student\/test-series/);
});

const examAttempt = {
  ...attempt,
  user_name: "Test Candidate",
  questions: [
    {
      ...question,
      selected_options: [],
      text: "[Quantitative Aptitude]\nFirst question",
    },
    {
      ...question,
      id: 10,
      selected_options: [],
      text: "[Quantitative Aptitude]\nSecond question",
    },
    {
      ...question,
      id: 14,
      selected_options: [11],
      text: "[General Awareness]\nThird question",
    },
  ],
};
function exam(api = {}, options = {}) {
  return harness("../src/components/test-series/AttemptPlayer.tsx", {
    props: { id: 340 },
    api: { getAttempt: async () => examAttempt, ...api },
    ...options,
  });
}
const buttonNamed = (view, label) =>
  find(
    view.render(),
    (node) =>
      node.type === "button" &&
      React.Children.toArray(node.props.children).join("") === label,
  );
const paletteQuestion = (view, number) =>
  find(
    view.render(),
    (node) =>
      node.type === "button" &&
      node.props["aria-label"]?.startsWith(`Question ${number},`),
  );

test("the exam palette distinguishes all five states and counts each saved response once", () => {
  const questions = Array.from({ length: 5 }, (_, index) => ({
    ...question,
    id: index + 1,
    selected_options: [3, 5].includes(index + 1) ? [11] : [],
  }));
  const navigation = { visited: [2, 3, 4, 5], reviewed: [4, 5] };
  assert.deepEqual(
    questions.map((item) => examHelpers.questionStatus(item, navigation)),
    ["not_visited", "not_answered", "answered", "review", "answered_review"],
  );
  assert.deepEqual(examHelpers.examCounts(questions, navigation), {
    not_visited: 1,
    not_answered: 1,
    answered: 1,
    review: 1,
    answered_review: 1,
  });
});

test("sections use the paper's actual headings and navigation rejects stale or corrupt stored IDs", () => {
  assert.deepEqual(examHelpers.examSections(examAttempt.questions), [
    { name: "Quantitative Aptitude", indices: [0, 1] },
    { name: "General Awareness", indices: [2] },
  ]);
  assert.deepEqual(examHelpers.questionContent("[A, B] is a set."), {
    section: "Questions",
    text: "[A, B] is a set.",
  });
  assert.deepEqual(examHelpers.examSections([question]), [
    { name: "Questions", indices: [0] },
  ]);
  assert.deepEqual(
    examHelpers.restoreExamNavigation(
      JSON.stringify({
        visited: [9, 9, 100, "10"],
        reviewed: [10, 100],
        currentQuestion: 100,
      }),
      [9, 10],
    ),
    { visited: [9], reviewed: [10], currentQuestion: 9 },
  );
  assert.deepEqual(examHelpers.restoreExamNavigation("invalid JSON", [9]), {
    visited: [],
    reviewed: [],
    currentQuestion: 9,
  });
  assert.notEqual(
    examHelpers.examStorageKey(8, 340),
    examHelpers.examStorageKey(9, 340),
  );
  assert.notEqual(
    examHelpers.examStorageKey(8, 340),
    examHelpers.examStorageKey(8, 341),
  );
});

test("review, clear and save-next update the palette while only answer changes reach the API", async () => {
  const writes = [];
  const view = exam({
    saveAttemptAnswer: async (_attemptId, questionId, options) => {
      writes.push({ questionId, options: [...options] });
      return { status: "saved", remaining_seconds: 90 };
    },
  });
  await view.settle();
  assert.equal(
    paletteQuestion(view, 1).props["aria-label"],
    "Question 1, Not answered",
  );
  assert.equal(
    paletteQuestion(view, 2).props["aria-label"],
    "Question 2, Not visited",
  );
  buttonNamed(view, "Mark for Review & Next").props.onClick();
  await view.settle();
  assert.equal(
    paletteQuestion(view, 1).props["aria-label"],
    "Question 1, Marked for review",
  );
  assert.equal(paletteQuestion(view, 2).props["aria-current"], "step");
  assert.equal(writes.length, 0);
  paletteQuestion(view, 1).props.onClick();
  await view.settle();
  find(view.render(), (node) => node.type === "input").props.onChange();
  await view.settle();
  assert.equal(
    paletteQuestion(view, 1).props["aria-label"],
    "Question 1, Answered & marked",
  );
  buttonNamed(view, "Clear Response").props.onClick();
  await view.settle();
  assert.equal(
    paletteQuestion(view, 1).props["aria-label"],
    "Question 1, Marked for review",
  );
  find(view.render(), (node) => node.type === "input").props.onChange();
  await view.settle();
  buttonNamed(view, "Save & Next").props.onClick();
  await view.settle();
  assert.equal(
    paletteQuestion(view, 1).props["aria-label"],
    "Question 1, Answered",
  );
  assert.equal(paletteQuestion(view, 2).props["aria-current"], "step");
  assert.deepEqual(writes, [
    { questionId: 9, options: [11] },
    { questionId: 9, options: [] },
    { questionId: 9, options: [11] },
  ]);
});

test("navigation and save-next wait for answer acknowledgement", async () => {
  let release;
  const view = exam({
    saveAttemptAnswer: () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  });
  await view.settle();
  const staleNext = buttonNamed(view, "Save & Next");
  find(view.render(), (node) => node.type === "input").props.onChange();
  staleNext.props.onClick();
  await view.settle();
  assert.equal(buttonNamed(view, "Save & Next").props.disabled, true);
  assert.equal(paletteQuestion(view, 2).props.disabled, true);
  assert.equal(paletteQuestion(view, 1).props["aria-current"], "step");
  release({ status: "saved", remaining_seconds: 90 });
  await view.settle();
  buttonNamed(view, "Save & Next").props.onClick();
  await view.settle();
  assert.equal(paletteQuestion(view, 2).props["aria-current"], "step");
});

test("review flags and current question survive refresh without storing answers or crossing accounts", async () => {
  const storage = new Map();
  const first = exam({}, { storage });
  await first.settle();
  buttonNamed(first, "Mark for Review & Next").props.onClick();
  await first.settle();
  const saved = JSON.parse(storage.get(examHelpers.examStorageKey(8, 340)));
  assert.deepEqual(saved, {
    visited: [9, 10],
    reviewed: [9],
    currentQuestion: 10,
  });
  const resumed = exam({}, { storage });
  await resumed.settle();
  assert.equal(
    paletteQuestion(resumed, 1).props["aria-label"],
    "Question 1, Marked for review",
  );
  assert.equal(paletteQuestion(resumed, 2).props["aria-current"], "step");
  const otherAccount = exam(
    {
      getAttempt: async () => ({
        ...examAttempt,
        user: { id: 22, name: "Other" },
      }),
    },
    {
      storage,
      account: { ...student, id: 22 },
    },
  );
  await otherAccount.settle();
  assert.equal(
    paletteQuestion(otherAccount, 1).props["aria-label"],
    "Question 1, Not answered",
  );
  assert.equal(paletteQuestion(otherAccount, 1).props["aria-current"], "step");
});

test("paper preview hides solutions, section navigation uses real questions, and submission shows a summary", async () => {
  const view = exam();
  await view.settle();
  buttonNamed(view, "Question Paper").props.onClick();
  assert.match(view.html(), /First question|Second question|Third question/);
  assert.doesNotMatch(view.html(), /PRIVATE EXPLANATION|Correct answer/);
  buttonNamed(view, "Go to question 3").props.onClick();
  await view.settle();
  assert.equal(paletteQuestion(view, 3).props["aria-current"], "step");
  assert.match(view.html(), /Test Candidate/);
  assert.doesNotMatch(view.html(), /Section time|Roll number/);
  buttonNamed(view, "Submit test").props.onClick();
  assert.match(view.html(), /1 answered|2 unanswered/);
  assert.match(view.html(), /cannot change answers after submission/);
  buttonNamed(view, "Return to test").props.onClick();
  assert.doesNotMatch(view.html(), /cannot change answers after submission/);
});
