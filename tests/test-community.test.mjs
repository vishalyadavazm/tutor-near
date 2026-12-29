import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as catalogHelpers from "../src/lib/test-catalog.ts";
import * as React from "react";
import * as jsx from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { API } from "../src/constants/api.ts";
import * as community from "../src/lib/test-community.ts";
import * as seriesHelpers from "../src/lib/test-series.ts";
import * as attempts from "../src/lib/test-attempt.ts";

const compiled = new Map();
function code(file) {
  if (!compiled.has(file))
    compiled.set(
      file,
      ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
        fileName: file,
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      }).outputText,
    );
  return compiled.get(file);
}
const plain = (value) => JSON.parse(JSON.stringify(value));
function service(api) {
  const exports = {};
  vm.runInNewContext(code("../src/services/test-community.service.ts"), {
    exports,
    Error,
    require(name) {
      if (name === "@/lib/axios") return api;
      if (name === "@/constants/api") return { API };
      if (name === "@/lib/test-community") return community;
      throw Error(name);
    },
  });
  return exports;
}
const page = (data) => ({
  data,
  info: {
    page: 1,
    per_page: 10,
    more_records: false,
    total_records: data.length,
  },
});
const actor = {
  id: 7,
  profile_type: "Student",
  is_admin: false,
  permissions: {},
};
const series = {
  id: 5,
  name: "Practice test",
  category: { id: 2, name: "SSC" },
  description: "Practice",
  duration_minutes: 20,
  question_count: 2,
  is_published: true,
  is_active: true,
  is_attempted: true,
  created_by: { id: 99, name: "Teacher" },
  total_likes: 4,
  is_liked: false,
  is_saved: false,
  my_rating: null,
  rating_count: 0,
  average_rating: 0,
};
const report = {
  id: 21,
  test_series: { id: 5, name: series.name },
  question: 9,
  attempt: 13,
  user: { id: 7, name: "Student" },
  type: "wrong_answer",
  message: "The answer needs checking.",
  status: "open",
  reply: "",
  replied_by: null,
  replied_at: null,
  created_t: "2026-12-16",
};
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("feedback creation/editing and creator replies send only each actor's documented fields", async () => {
  const calls = [];
  const api = service({
    post: async (...args) => calls.push(["post", ...plain(args)]),
    patch: async (...args) => calls.push(["patch", ...plain(args)]),
    delete: async (...args) => calls.push(["delete", ...plain(args)]),
  });
  await api.createTestFeedback(
    5,
    { type: "wrong_answer", message: " Check answer ", question: 9 },
    13,
  );
  await api.updateTestFeedback(21, {
    type: "typo",
    message: " Spelling ",
    question: null,
    status: "resolved",
    reply: "Injected",
  });
  await api.replyToTestFeedback(21, "resolved", " Fixed, thanks ");
  await api.deleteTestFeedback(21);
  assert.deepEqual(calls, [
    [
      "post",
      API.TEST_FEEDBACK,
      {
        test_series: 5,
        type: "wrong_answer",
        message: "Check answer",
        question: 9,
        attempt: 13,
      },
    ],
    [
      "patch",
      `${API.TEST_FEEDBACK}/21`,
      { type: "typo", message: "Spelling", question: null },
    ],
    [
      "patch",
      `${API.TEST_FEEDBACK}/21`,
      { status: "resolved", reply: "Fixed, thanks" },
    ],
    ["delete", `${API.TEST_FEEDBACK}/21`],
  ]);
});

test("feedback, reviews and bookmarks use backend pagination and ownership-scoped endpoints", async () => {
  const calls = [];
  const api = service({
    get: async (path, config) => {
      calls.push({ path, params: plain(config.params), signal: config.signal });
      return { data: page([]) };
    },
  });
  const signal = new AbortController().signal;
  await api.getTestFeedback(3, { testId: 5, status: "open" }, signal);
  await api.getTestReviews(5, 2, signal);
  await api.getSavedTests(1, signal);
  assert.deepEqual(calls, [
    {
      path: API.TEST_FEEDBACK,
      params: {
        page: 3,
        per_page: 10,
        sort: "-id",
        filter: "test_series:eq:5,status:eq:open",
      },
      signal,
    },
    {
      path: API.TEST_RATING,
      params: {
        page: 2,
        per_page: 10,
        sort: "-id",
        filter: "test_series:eq:5",
      },
      signal,
    },
    {
      path: API.TEST_SAVED,
      params: { page: 1, per_page: 10, sort: "-id" },
      signal,
    },
  ]);
});

test("likes and bookmarks use the test ID, while removing a saved record uses its saved-record ID", async () => {
  const calls = [];
  const api = service({
    post: async (...args) => {
      calls.push(["post", ...plain(args)]);
      return { status: 200, data: { status: "already saved" } };
    },
    delete: async (...args) => calls.push(["delete", ...plain(args)]),
  });
  await api.setTestLiked(5, true);
  await api.setTestLiked(5, false);
  await api.setTestSaved(5, true);
  await api.setTestSaved(5, false);
  await api.removeSavedTest(777);
  assert.deepEqual(calls, [
    ["post", API.TEST_LIKES, { test_series: 5 }],
    ["delete", API.TEST_LIKES, { params: { test_series: 5 } }],
    ["post", API.TEST_SAVED, { test_series: 5 }],
    ["delete", API.TEST_SAVED, { params: { test_series: 5 } }],
    ["delete", `${API.TEST_SAVED}/777`],
  ]);
});

test("invalid ratings, report types, message lengths and IDs fail before a mutation request", async () => {
  const calls = [];
  const api = service({
    post: async (...args) => calls.push(args),
    patch: async (...args) => calls.push(args),
  });
  for (const stars of [0, 6, 2.5])
    await assert.rejects(api.rateTest(5, stars, ""), /1 to 5/);
  await assert.rejects(
    api.createTestFeedback(5, { type: "other", message: " " }),
    /required/,
  );
  await assert.rejects(
    api.createTestFeedback(5, { type: "other", message: "a".repeat(2001) }),
    /2000/,
  );
  await assert.rejects(
    api.createTestFeedback(5, { type: "injected", message: "Issue" }),
    /type/,
  );
  await assert.rejects(
    api.replyToTestFeedback(21, "invalid", "Reply"),
    /status/,
  );
  await assert.rejects(api.setTestSaved(-1, true), /Invalid/);
  assert.equal(calls.length, 0);
  await api.rateTest(5, 4, " Good test ");
  assert.deepEqual(plain(calls[0]), [
    API.TEST_RATING,
    { test_series: 5, rating: 4, review: "Good test" },
  ]);
});

test("reporters edit/delete only open reports; creators reply and Admin can delete closed reports", () => {
  assert.deepEqual(community.feedbackAccess(report, actor), {
    edit: true,
    remove: true,
    reply: false,
  });
  assert.deepEqual(
    community.feedbackAccess({ ...report, status: "resolved" }, actor),
    { edit: false, remove: false, reply: false },
  );
  assert.deepEqual(
    community.feedbackAccess(report, {
      ...actor,
      id: 99,
      profile_type: "Teacher",
    }),
    { edit: false, remove: false, reply: true },
  );
  assert.deepEqual(
    community.feedbackAccess(
      { ...report, status: "rejected" },
      { ...actor, id: 1, is_admin: true },
    ),
    { edit: false, remove: true, reply: true },
  );
  assert.deepEqual(community.feedbackAccess(report, null), {
    edit: false,
    remove: false,
    reply: false,
  });
});

function find(node, check) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node))
    return node.map((item) => find(item, check)).find(Boolean) ?? null;
  return check(node) ? node : find(node.props?.children, check);
}
function content(node) {
  if (node == null || typeof node === "boolean") return "";
  if (Array.isArray(node)) return node.map(content).join("");
  return typeof node === "object"
    ? content(node.props?.children)
    : String(node);
}
function harness(
  file,
  { api = {}, props = {}, account = actor, exportName = "default" } = {},
) {
  const values = [];
  const effects = new Map();
  const calls = [];
  let cursor = 0;
  const react = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in values))
        values[index] = typeof initial === "function" ? initial() : initial;
      return [
        values[index],
        (value) => {
          values[index] =
            typeof value === "function" ? value(values[index]) : value;
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = { current: initial };
      return values[index];
    },
    useEffect(effect, deps) {
      const index = cursor++;
      if (
        !values[index] ||
        deps.some((value, i) => value !== values[index].deps[i])
      ) {
        const cleanup = values[index]?.cleanup;
        values[index] = { deps, cleanup };
        effects.set(index, effect);
      }
    },
  };
  const exports = {};
  vm.runInNewContext(code(file), {
    exports,
    Error,
    AbortController,
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return jsx;
      if (name.startsWith("react-icons/"))
        return new Proxy({}, { get: () => () => null });
      if (name === "@/lib/test-catalog") return catalogHelpers;
      if (name === "./TestCatalogFilters") return "catalog-filters";
      if (name === "./SubCategoryForm") return "subcategory-form";
      if (name === "next/link")
        return ({ children, ...rest }) =>
          React.createElement("a", rest, children);
      if (name === "@/components/ui/Select")
        return ({ options, onValueChange, ...rest }) =>
          React.createElement(
            "select",
            { ...rest, onChange: (event) => onValueChange(event.target.value) },
            options.map((item) =>
              React.createElement(
                "option",
                { key: item.value, value: item.value },
                item.label,
              ),
            ),
          );
      if (name === "@/lib/test-community") return community;
      if (name === "@/lib/test-series") return seriesHelpers;
      if (name === "@/lib/test-attempt") return attempts;
      if (name === "@/lib/notifications") return { notifySuccess() {} };
      if (name === "@/services/test-community.service")
        return {
          getTestFeedback: async () => page([report]),
          getSavedTests: async () => page([]),
          ...api,
        };
      if (name === "@/services/test-series.service")
        return { getTestRecord: async () => series, ...api };
      if (name === "@/services/test-attempt.service") return api;
      if (name === "./AttemptButton") return () => null;
      if (name === "./TestCreator") return () => null;
      if (name === "./PermissionsProvider")
        return {
          usePermissions: () => ({
            account,
            email: "",
            can: (module, action) =>
              seriesHelpers.permitted(account, module, action),
          }),
          ModuleGate: ({ children, module, adminOnly }) => {
            calls.push({ gate: true, module });
            return !account || (adminOnly && !account.is_admin)
              ? null
              : children;
          },
        };
      if (name === "./TestUI")
        return {
          card: "card",
          secondary: "secondary",
          primary: "primary",
          input: "input",
          errorText: (error) => error.message,
          ErrorNote: ({ message }) =>
            message
              ? React.createElement("p", { role: "alert" }, message)
              : null,
          TestModal: ({ children, title }) =>
            React.createElement(
              "div",
              { role: "dialog", "aria-label": title },
              children,
            ),
          ConfirmDelete: ({ onDelete }) =>
            React.createElement(
              "button",
              { onClick: onDelete },
              "Confirm delete",
            ),
          Pagination: () => null,
        };
      throw Error(name);
    },
  });
  function expand(node) {
    if (Array.isArray(node)) return node.map(expand);
    if (!node || typeof node !== "object") return node;
    if (typeof node.type === "function") return expand(node.type(node.props));
    return Array.isArray(node.props.children)
      ? React.cloneElement(node, {}, ...node.props.children.map(expand))
      : React.cloneElement(node, {}, expand(node.props.children));
  }
  function render() {
    cursor = 0;
    return expand(React.createElement(exports[exportName], props));
  }
  return {
    render,
    calls,
    html: () => renderToStaticMarkup(render()),
    async settle() {
      for (let n = 0; n < 6; n++) {
        render();
        const queued = [...effects];
        effects.clear();
        for (const [i, effect] of queued) {
          values[i].cleanup?.();
          values[i].cleanup = effect();
        }
        await new Promise((done) => setImmediate(done));
        if (!effects.size && !queued.length) break;
      }
      return render();
    },
  };
}

test("likes acknowledge only the selected test, coalesce duplicate clicks, and never reload the catalog", async () => {
  const pending = deferred();
  const writes = [];
  let reads = 0;
  const view = harness("../src/components/test-series/TestEngagement.tsx", {
    props: { series, compact: true },
    api: {
      setTestLiked: async (...args) => {
        writes.push(args);
        await pending.promise;
      },
      getTestRecord: async () => {
        reads += 1;
        return series;
      },
    },
  });
  const like = find(view.render(), (node) => node.props?.title === "Like test");
  assert.equal(like.props.disabled, false); // No test_series/test_attempt CRUD permissions are required.
  like.props.onClick();
  like.props.onClick();
  assert.equal(
    find(view.render(), (node) => node.props?.title === "Like test").props[
      "aria-pressed"
    ],
    false,
  );
  assert.equal(writes.length, 1);
  pending.resolve();
  await view.settle();
  const liked = find(
    view.render(),
    (node) => node.props?.title === "Unlike test",
  );
  assert.equal(liked.props["aria-pressed"], true);
  assert.equal(content(liked), "Liked5");
  assert.deepEqual(writes, [[5, true]]);
  assert.equal(reads, 0);
});

test("failed likes preserve state; unfinished tests and the creator cannot rate or like", async () => {
  const failed = harness("../src/components/test-series/TestEngagement.tsx", {
    props: { series },
    api: {
      setTestLiked: async () => {
        throw Error("Network unavailable");
      },
    },
  });
  find(
    failed.render(),
    (node) => node.props?.title === "Like test",
  ).props.onClick();
  await failed.settle();
  assert.match(failed.html(), /Network unavailable/);
  assert.equal(
    content(find(failed.render(), (node) => node.props?.title === "Like test")),
    "Like (4)",
  );
  for (const data of [
    { ...series, is_attempted: false },
    { ...series, created_by: { id: actor.id } },
  ]) {
    let writes = 0;
    const view = harness("../src/components/test-series/TestEngagement.tsx", {
      props: { series: data },
      api: {
        setTestLiked: async () => {
          writes += 1;
        },
      },
    });
    const like = find(
      view.render(),
      (node) => node.type === "button" && content(node).startsWith("Like"),
    );
    assert.equal(like.props.disabled, true);
    like.props.onClick();
    await view.settle();
    assert.equal(writes, 0);
    assert.equal(
      find(
        view.render(),
        (node) => node.type === "button" && content(node) === "Rate test",
      ),
      null,
    );
  }
});

test("bookmarking does not require an attempt, and successful duplicate-save responses update only that bookmark", async () => {
  const writes = [];
  const view = harness("../src/components/test-series/TestEngagement.tsx", {
    props: { series: { ...series, is_attempted: false } },
    api: {
      setTestSaved: async (...args) => {
        writes.push(args);
        return { status: "already saved" };
      },
    },
  });
  const save = find(
    view.render(),
    (node) => node.type === "button" && content(node) === "Save",
  );
  assert.equal(save.props.disabled, false);
  save.props.onClick();
  await view.settle();
  const saved = find(
    view.render(),
    (node) => node.type === "button" && content(node) === "Saved",
  );
  assert.equal(saved.props["aria-pressed"], true);
  saved.props.onClick();
  await view.settle();
  assert.deepEqual(writes, [
    [5, true],
    [5, false],
  ]);
});

test("a confirmed rating stays immutable even when refreshing aggregate ratings fails", async () => {
  const writes = [];
  const view = harness("../src/components/test-series/TestEngagement.tsx", {
    props: { series },
    api: {
      rateTest: async (...args) => writes.push(args),
      getTestRecord: async () => {
        throw Error("Refresh unavailable");
      },
    },
  });
  find(
    view.render(),
    (node) => node.type === "button" && content(node) === "Rate test",
  ).props.onClick();
  find(
    view.render(),
    (node) => node.props?.["aria-label"] === "Rate 4 out of 5",
  ).props.onClick();
  find(view.render(), (node) => node.type === "textarea").props.onChange({
    target: { value: "Good level" },
  });
  const form = find(view.render(), (node) => node.type === "form");
  form.props.onSubmit({ preventDefault() {} });
  form.props.onSubmit({ preventDefault() {} });
  await view.settle();
  assert.deepEqual(writes, [[5, 4, "Good level"]]);
  assert.match(view.html(), /Your rating: 4 \/ 5/);
  assert.equal(
    find(
      view.render(),
      (node) => node.type === "button" && content(node) === "Rate test",
    ),
    null,
  );
});

test("an in-progress report keeps the attempt and question context without new CRUD permissions", async () => {
  const writes = [];
  const view = harness("../src/components/test-series/TestFeedback.tsx", {
    exportName: "FeedbackButton",
    props: {
      test: { id: 5, name: "Practice" },
      attemptId: 13,
      questionId: 9,
      timerRunning: true,
    },
    api: { createTestFeedback: async (...args) => writes.push(plain(args)) },
  });
  find(view.render(), (node) => node.type === "button").props.onClick();
  assert.match(view.html(), /timer continues/);
  find(
    view.render(),
    (node) => node.props?.["aria-label"] === "Issue type",
  ).props.onChange({ target: { value: "wrong_answer" } });
  find(view.render(), (node) => node.type === "textarea").props.onChange({
    target: { value: "Check the answer" },
  });
  await find(view.render(), (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  assert.deepEqual(writes, [
    [5, { type: "wrong_answer", message: "Check the answer", question: 9 }, 13],
  ]);
});

test("feedback and saved pages remain available with no module CRUD grants", async () => {
  const feedback = harness("../src/components/test-series/TestFeedback.tsx");
  await feedback.settle();
  assert.match(feedback.html(), /The answer needs checking/);
  assert.ok(
    find(
      feedback.render(),
      (node) => node.type === "button" && content(node) === "Edit",
    ),
  );
  assert.equal(
    find(
      feedback.render(),
      (node) =>
        node.type === "button" && content(node) === "Reply / update status",
    ),
    null,
  );
  assert.ok(feedback.calls.every((call) => !call.module));
  let removed = false;
  const removals = [];
  const saved = harness("../src/components/test-series/SavedTests.tsx", {
    api: {
      getSavedTests: async () =>
        page(
          removed
            ? []
            : [
                {
                  id: 777,
                  test_series: { id: 5, name: series.name },
                  test_series_detail: series,
                },
              ],
        ),
      removeSavedTest: async (id) => {
        removals.push(id);
        removed = true;
      },
    },
  });
  await saved.settle();
  assert.match(saved.html(), /Practice test/);
  await find(
    saved.render(),
    (node) => node.type === "button" && content(node) === "Remove from saved",
  ).props.onClick();
  await saved.settle();
  assert.deepEqual(removals, [777]);
  assert.match(saved.html(), /not saved any tests/);
  assert.ok(saved.calls.every((call) => !call.module));
});

test("a reporter edits an open report and can clear its question without changing status or reply", async () => {
  const writes = [];
  let record = report;
  const view = harness("../src/components/test-series/TestFeedback.tsx", {
    api: {
      getTestFeedback: async () => page([record]),
      updateTestFeedback: async (id, input) => {
        writes.push([id, plain(input)]);
        record = { ...record, ...input };
      },
    },
  });
  await view.settle();
  find(
    view.render(),
    (node) => node.type === "button" && content(node) === "Edit",
  ).props.onClick();
  find(
    view.render(),
    (node) => node.props?.["aria-label"] === "Feedback question",
  ).props.onChange({ target: { value: "" } });
  find(view.render(), (node) => node.type === "textarea").props.onChange({
    target: { value: "Updated explanation" },
  });
  await find(view.render(), (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  await view.settle();
  assert.deepEqual(writes, [
    [
      21,
      { type: "wrong_answer", message: "Updated explanation", question: null },
    ],
  ]);
  assert.match(view.html(), /Updated explanation/);
});

test("a creator resolves feedback with a reply, and Admin can delete closed reports", async () => {
  let record = report;
  const replies = [];
  const creator = harness("../src/components/test-series/TestFeedback.tsx", {
    account: { ...actor, id: 99, profile_type: "Teacher" },
    api: {
      getTestFeedback: async () => page([record]),
      replyToTestFeedback: async (...args) => {
        replies.push(args);
        record = { ...record, status: args[1], reply: args[2] };
      },
    },
  });
  await creator.settle();
  assert.equal(
    find(
      creator.render(),
      (node) => node.type === "button" && content(node) === "Edit",
    ),
    null,
  );
  find(
    creator.render(),
    (node) =>
      node.type === "button" && content(node) === "Reply / update status",
  ).props.onClick();
  find(
    creator.render(),
    (node) => node.props?.["aria-label"] === "Feedback status",
  ).props.onChange({ target: { value: "resolved" } });
  find(creator.render(), (node) => node.type === "textarea").props.onChange({
    target: { value: "Corrected the answer key." },
  });
  await find(creator.render(), (node) => node.type === "form").props.onSubmit({
    preventDefault() {},
  });
  await creator.settle();
  assert.deepEqual(replies, [[21, "resolved", "Corrected the answer key."]]);
  assert.match(creator.html(), /Corrected the answer key/);
  const deleted = [];
  const admin = harness("../src/components/test-series/TestFeedback.tsx", {
    account: { ...actor, id: 1, is_admin: true },
    props: { adminOnly: true },
    api: {
      getTestFeedback: async () => page(deleted.length ? [] : [record]),
      deleteTestFeedback: async (id) => deleted.push(id),
    },
  });
  await admin.settle();
  find(
    admin.render(),
    (node) => node.type === "button" && content(node) === "Delete",
  ).props.onClick();
  await find(
    admin.render(),
    (node) => node.type === "button" && content(node) === "Confirm delete",
  ).props.onClick();
  await admin.settle();
  assert.deepEqual(deleted, [21]);
  assert.match(admin.html(), /No feedback found/);
});
