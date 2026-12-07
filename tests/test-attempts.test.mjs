import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { API } from "../src/constants/api.ts";
import { permitted } from "../src/lib/test-series.ts";
import * as attemptHelpers from "../src/lib/test-attempt.ts";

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
        ? { status: 409, data: { attempt_id: 340 } }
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
  } = {},
) {
  const state = [];
  const queued = new Map();
  const timers = new Set();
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
    ErrorNote: ({ message }) =>
      message ? React.createElement("p", { role: "alert" }, message) : null,
    errorText: (error) => error.message,
    useTestList: list,
  };
  vm.runInNewContext(code(path), {
    exports,
    Error,
    AbortController,
    Date: class extends Date {
      static now() {
        return clock;
      }
    },
    window: {
      setInterval(fn) {
        timers.add(fn);
        return fn;
      },
      clearInterval(fn) {
        timers.delete(fn);
      },
      addEventListener() {},
      removeEventListener() {},
    },
    document: { addEventListener() {}, removeEventListener() {} },
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "next/link") return Link;
      if (name === "next/navigation")
        return {
          useRouter: () => ({ push: (path) => navigations.push(path) }),
        };
      if (name === "@/lib/test-attempt") return attemptHelpers;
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
          testFilter: (field, query) =>
            query ? `${field}:contains:${query}` : "",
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
      if (name === "./AttemptButton")
        return function MockAttemptButton() { return React.createElement("button", null, "Attempt test"); };
      throw new Error(name);
    },
  });
  let tree;
  const render = (component = exports.default) => {
    cursor = 0;
    tree = component(props);
    if (tree?.type === "module-gate")
      tree = tree.props.children.type(tree.props.children.props);
    return tree;
  };
  return {
    exports,
    navigations,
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

test("the student catalog requests only active published tests and exposes no management controls", () => {
  let query;
  const view = harness("../src/components/test-series/StudentTests.tsx", {
    list: (_kind, value) => {
      query = value;
      return {
        data: [
          series,
          { ...series, id: 6, name: "DRAFT HIDDEN", is_published: false },
        ],
        info: {},
        loading: false,
        error: "",
      };
    },
  });
  const html = view.html();
  assert.match(query.filter, /is_published:eq:true,is_active:eq:true/);
  assert.equal(query.per_page, 10);
  assert.match(html, /Published Math|Attempt test/);
  assert.doesNotMatch(html, /DRAFT HIDDEN|Create test|Add test|Edit test/);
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
  assert.equal(calls, 1);
  release();
  await view.settle();
  assert.deepEqual(view.navigations, ["/student/test-series/attempts/340"]);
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
  assert.match(view.html(), /-1.00 \/ 3.00/);
  assert.match(view.html(), /Correct answer/);
  await view.tick(20);
  assert.equal(submits, 1);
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
