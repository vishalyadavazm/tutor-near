import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { API } from "../src/constants/api.ts";
import { attemptRoutes } from "../src/lib/test-attempt.ts";

const compile = (file) =>
  ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
const series = { id: 5, name: "SSC CGL Practice" };
const record = {
  id: 340,
  test_series: series,
  user: { id: 8, name: "private@example.test" },
  user_name: "First Candidate",
  user_email: "private@example.test",
  status: "submitted",
  rank: 1,
  total_ranked: 3,
  score: "18.00",
  total_marks: "60.00",
  correct_count: 10,
  wrong_count: 4,
  skipped_count: 16,
  can_open: true,
  is_mine: true,
};
const page = (data, info = {}) => ({
  data,
  info: {
    page: 1,
    per_page: 10,
    more_records: false,
    total_records: data.length,
    ...info,
  },
});
const rows = [
  record,
  {
    ...record,
    id: 341,
    user: { id: 9, name: "Second Candidate" },
    user_name: "Second Candidate",
    is_mine: false,
    can_open: false,
  },
  {
    ...record,
    id: 342,
    user: { id: 10, name: "Third Candidate" },
    user_name: "Third Candidate",
    status: "time_up",
    rank: 3,
    score: "-2.00",
    is_mine: false,
    can_open: false,
  },
  {
    ...record,
    id: 343,
    user: { id: 11, name: "Unfinished Candidate" },
    user_name: "Unfinished Candidate",
    status: "in_progress",
    rank: null,
    score: null,
    is_mine: false,
    can_open: false,
  },
];
function service(get) {
  const exports = {};
  vm.runInNewContext(compile("../src/services/test-attempt.service.ts"), {
    exports,
    Error,
    require(name) {
      if (name === "@/lib/axios") return { get };
      if (name === "@/constants/api") return { API };
      throw Error(name);
    },
  });
  return exports;
}

test("leaderboard requests are scoped to one test, sorted by score and paginated on the backend", async () => {
  const calls = [];
  const signal = new AbortController().signal;
  const api = service(async (path, config) => {
    calls.push({
      path,
      params: JSON.parse(JSON.stringify(config.params)),
      signal: config.signal,
    });
    return { data: page(rows) };
  });
  const result = await api.getLeaderboardPage(5, 2, "time_up", signal);
  assert.equal(result.data[1].rank, 1);
  assert.equal(result.data[2].score, "-2.00");
  assert.deepEqual(calls, [
    {
      path: API.TEST_ATTEMPTS,
      params: {
        page: 2,
        per_page: 10,
        sort: "-score,id",
        filter: "test_series:eq:5,attempt_number:eq:1,status:eq:time_up",
      },
      signal,
    },
  ]);
  await api.getLeaderboardPage(5);
  assert.equal(calls[1].params.filter, "test_series:eq:5,attempt_number:eq:1");
  await assert.rejects(api.getLeaderboardPage(0), /Invalid/);
  await assert.rejects(api.getLeaderboardPage(5, -1), /Invalid/);
  await assert.rejects(api.getLeaderboardPage(5, 1, "invalid"), /Invalid/);
});

test("an unexpected attempt for a different test is never shown in a leaderboard", async () => {
  const api = service(async () => ({
    data: page([{ ...record, test_series: { id: 6, name: "Another test" } }]),
  }));
  await assert.rejects(api.getLeaderboardPage(5), /Unable to load/);
});

test("practice re-attempts cannot appear in the first-attempt leaderboard even if the API ignores its filter", async () => {
  const api = service(async () => ({ data: page([{ ...record, attempt_number: 2, is_first_attempt: false }]) }));
  await assert.rejects(api.getLeaderboardPage(5), /Unable to load/);
});

function find(tree, check) {
  if (!tree || typeof tree !== "object") return null;
  if (Array.isArray(tree))
    return tree.map((item) => find(item, check)).find(Boolean) ?? null;
  return check(tree) ? tree : find(tree.props?.children, check);
}
function view({
  get = async () => page(rows),
  allowed = true,
  role = "Student",
} = {}) {
  const state = [];
  const effects = new Map();
  let cursor = 0;
  const react = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [
        state[index],
        (next) => {
          state[index] = typeof next === "function" ? next(state[index]) : next;
        },
      ];
    },
    useEffect(effect, deps) {
      const index = cursor++;
      if (
        !state[index] ||
        deps.some((item, position) => item !== state[index].deps[position])
      ) {
        const cleanup = state[index]?.cleanup;
        state[index] = { deps, cleanup };
        effects.set(index, effect);
      }
    },
  };
  const exports = {};
  vm.runInNewContext(compile("../src/components/test-series/Leaderboard.tsx"), {
    exports,
    Error,
    AbortController,
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "@/lib/test-attempt") return { attemptRoutes };
      if (name === "next/link")
        return function MockLink({ children, ...props }) {
          return React.createElement("a", props, children);
        };
      if (name === "@/components/ui/Select") return "search-select";
      if (name === "@/services/test-attempt.service")
        return { getLeaderboardPage: get };
      if (name === "./PermissionsProvider")
        return {
          ModuleGate: "module-gate",
          usePermissions: () => ({
            account: { id: 8, profile_type: role },
            can: () => allowed,
          }),
        };
      if (name === "./TestUI")
        return {
          secondary: "button",
          errorText: (error) => error.message,
          ErrorNote: ({ message }) =>
            message
              ? React.createElement("p", { role: "alert" }, message)
              : null,
          TestModal: "test-dialog",
          Pagination: "list-pages",
        };
      throw Error(name);
    },
  });
  const render = (button = false) => {
    cursor = 0;
    return button
      ? exports.default({ series })
      : exports.TestLeaderboard({ series });
  };
  return {
    render,
    html() {
      return renderToStaticMarkup(render());
    },
    async settle() {
      for (let count = 0; count < 8; count += 1) {
        render();
        const queued = [...effects];
        effects.clear();
        for (const [index, effect] of queued) {
          state[index].cleanup?.();
          state[index].cleanup = effect();
        }
        await new Promise((resolve) => setImmediate(resolve));
        if (!effects.size) return render();
      }
      return render();
    },
  };
}

test("leaderboards preserve tied ranks and negative marks, hide emails, and link only to the student's own permitted attempt", async () => {
  const screen = view();
  await screen.settle();
  const html = screen.html();
  assert.match(html, /First Candidate/);
  assert.match(html, /Second Candidate/);
  assert.match(html, /-2.00 \/ 60.00/);
  assert.match(html, /Time completed|In progress/);
  assert.doesNotMatch(html, /private@example.test/);
  assert.match(html, /\/student\/test-series\/attempts\/340/);
  assert.doesNotMatch(html, /\/attempts\/341|\/attempts\/342|\/attempts\/343/);
  const tiedRanks = [...html.matchAll(/<td[^>]*>1<\/td>/g)];
  assert.equal(tiedRanks.length, 2);
  assert.equal(
    find(
      screen.render(),
      (node) =>
        node.type === "tr" && node.props.className === "bg-orange-50/60",
    ) !== null,
    true,
  );
});

test("the leaderboard never uses email as a public name or offers a result link when can_open is false", async () => {
  const screen = view({
    get: async () => page([{ ...record, user_name: null, can_open: false }]),
  });
  await screen.settle();
  assert.match(screen.html(), /Candidate/);
  assert.doesNotMatch(screen.html(), /private@example.test|\/attempts\/340/);
  const teacher = view({ role: "Teacher" });
  await teacher.settle();
  assert.match(teacher.html(), /href="\/test-series\/attempts\/340"/);
  assert.doesNotMatch(teacher.html(), /\/student\/test-series\/attempts\//);
  assert.equal(view({ allowed: false }).render(true), null);
});

test("pagination stays on the backend, status changes reset page one, and old requests are cancelled", async () => {
  const calls = [];
  const screen = view({
    get: async (...args) => {
      calls.push(args);
      return page(rows);
    },
  });
  await screen.settle();
  find(screen.render(), (node) => node.type === "list-pages").props.onPage(2);
  await screen.settle();
  assert.equal(calls[1][1], 2);
  assert.equal(calls[0][3].aborted, true);
  find(
    screen.render(),
    (node) => node.type === "search-select",
  ).props.onValueChange("submitted");
  await screen.settle();
  assert.equal(calls[2][0], 5);
  assert.equal(calls[2][1], 1);
  assert.equal(calls[2][2], "submitted");
});

test("failed leaderboard loads show an error and can refresh without displaying stale candidates", async () => {
  let fail = true;
  const screen = view({
    get: async () => {
      if (fail) throw Error("Network unavailable");
      return page([]);
    },
  });
  await screen.settle();
  assert.match(screen.html(), /Network unavailable/);
  assert.doesNotMatch(screen.html(), /First Candidate/);
  fail = false;
  find(
    screen.render(),
    (node) => node.type === "button" && node.props.children === "Refresh",
  ).props.onClick();
  await screen.settle();
  assert.match(screen.html(), /No attempts match/);
  assert.doesNotMatch(screen.html(), /Network unavailable/);
});
