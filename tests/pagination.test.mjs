import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { API } from "../src/constants/api.ts";
import * as pagination from "../src/lib/pagination.ts";

const compile = (file) =>
  ts.transpileModule(readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
function load(file, api = {}) {
  const exports = {};
  vm.runInNewContext(compile(file), {
    exports,
    Error,
    require(name) {
      if (name === "@/lib/axios") return api;
      if (name === "@/constants/api") return { API };
      if (name === "axios")
        return { isAxiosError: () => false, isCancel: () => false };
      if (name === "@/lib/api-error") return { getApiErrorMessage: () => "" };
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "@/lib/pagination") return pagination;
      throw Error(name);
    },
  });
  return exports.default;
}
const meta = { page: 1, perPage: 10, moreRecords: false, totalRecords: 5 };

function find(tree, predicate) {
  if (!tree || typeof tree !== "object") return null;
  if (Array.isArray(tree))
    return tree.map((node) => find(node, predicate)).find(Boolean) ?? null;
  return predicate(tree) ? tree : find(tree.props?.children, predicate);
}

test("the API's five-record example shows page one of one and the actual visible range", () => {
  const result = pagination.pageSummary(meta, 5);
  assert.equal(result.pageLabel, "Page 1 of 1");
  assert.equal(result.rangeLabel, "Showing 1–5 of 5");
  assert.equal(result.hasNext, false);
});

test("partial last pages use filtered totals, while a zero total remains zero", () => {
  const last = pagination.pageSummary(
    { ...meta, page: 3, totalRecords: 23, moreRecords: true },
    3,
  );
  assert.equal(last.pageLabel, "Page 3 of 3");
  assert.equal(last.rangeLabel, "Showing 21–23 of 23");
  assert.equal(last.hasNext, false);
  const empty = pagination.pageSummary(
    { ...meta, totalRecords: 0, moreRecords: true },
    0,
  );
  assert.equal(empty.rangeLabel, "Showing 0–0 of 0");
  assert.equal(empty.hasNext, false);
  assert.equal(
    pagination.pageSummary({ ...meta, page: 2, totalRecords: 5 }, 5).rangeLabel,
    "Showing 0–0 of 5",
  );
});

test("page calculations use each endpoint's real page size and totals take precedence over the old flag", () => {
  const tutors = pagination.pageSummary(
    { ...meta, page: 2, perPage: 12, totalRecords: 25 },
    12,
  );
  assert.equal(tutors.rangeLabel, "Showing 13–24 of 25");
  assert.equal(tutors.hasNext, true);
  const history = pagination.pageSummary(
    { ...meta, page: 2, perPage: 200, totalRecords: 401 },
    200,
  );
  assert.equal(history.rangeLabel, "Showing 201–400 of 401");
  assert.equal(history.pages, 3);
});

test("older responses without a valid total keep next-page navigation without inventing counts", () => {
  for (const totalRecords of [null, undefined, -1, NaN, "23"]) {
    const summary = pagination.pageSummary(
      { ...meta, page: 2, totalRecords, moreRecords: true },
      7,
    );
    assert.equal(summary.pageLabel, "Page 2");
    assert.equal(summary.rangeLabel, "Showing 11–17");
    assert.equal(summary.hasNext, true);
  }
});

test("the shared pager renders totals, prevents overflow, and passes the correct next page", () => {
  const Pager = load("../src/components/common/ListPagination.tsx");
  const calls = [];
  const tree = Pager({ ...meta, count: 5, onPage: (page) => calls.push(page) });
  const html = renderToStaticMarkup(tree);
  assert.match(html, /Page 1 of 1/);
  assert.match(html, /Showing 1–5 of 5/);
  assert.equal((html.match(/disabled=""/g) ?? []).length, 2);
  const second = Pager({
    ...meta,
    page: 2,
    totalRecords: 23,
    count: 10,
    onPage: (page) => calls.push(page),
  });
  find(
    second,
    (node) => node.props?.["aria-label"] === "Next page",
  ).props.onClick();
  assert.deepEqual(calls, [3]);
  const loading = renderToStaticMarkup(
    Pager({ ...meta, count: 5, busy: true, onPage() {} }),
  );
  assert.match(loading, /Loading/);
  assert.doesNotMatch(loading, /Showing/);
});

test("page numbers show first, current and last pages with a bounded ellipsis window", () => {
  assert.deepEqual(pagination.pageNumbers(1, 10), [
    1,
    2,
    3,
    4,
    5,
    "gap-end",
    10,
  ]);
  assert.deepEqual(pagination.pageNumbers(5, 10), [
    1,
    "gap-start",
    4,
    5,
    6,
    "gap-end",
    10,
  ]);
  assert.deepEqual(pagination.pageNumbers(10, 10), [
    1,
    "gap-start",
    6,
    7,
    8,
    9,
    10,
  ]);
  assert.deepEqual(pagination.pageNumbers(3, 4), [1, 2, 3, 4]);
  assert.deepEqual(pagination.pageNumbers(1, null), []);
  assert.deepEqual(pagination.pageNumbers(1, 1), [1]);
  assert.ok(pagination.pageNumbers(50000, 100000).length <= 7);
  for (let pages = 1; pages <= 50; pages += 1) {
    for (let current = 1; current <= pages; current += 1) {
      const numbers = pagination
        .pageNumbers(current, pages)
        .filter((item) => typeof item === "number");
      assert.equal(numbers[0], 1);
      assert.equal(numbers.at(-1), pages);
      assert.ok(numbers.includes(current));
      assert.equal(new Set(numbers).size, numbers.length);
      assert.ok(
        numbers.every(
          (number, index) =>
            number >= 1 &&
            number <= pages &&
            (index === 0 || number > numbers[index - 1]),
        ),
      );
    }
  }
});

test("number buttons jump directly to a page, highlight the current page, and skip redundant requests", () => {
  const Pager = load("../src/components/common/ListPagination.tsx");
  const calls = [];
  const tree = Pager({
    ...meta,
    page: 5,
    totalRecords: 100,
    count: 10,
    onPage: (page) => calls.push(page),
  });
  find(
    tree,
    (node) => node.props?.["aria-label"] === "Go to page 10",
  ).props.onClick();
  find(
    tree,
    (node) => node.props?.["aria-label"] === "Go to page 5",
  ).props.onClick();
  assert.deepEqual(calls, [10]);
  assert.equal(
    find(tree, (node) => node.props?.["aria-current"] === "page").props
      .children,
    5,
  );
  assert.match(renderToStaticMarkup(tree), /Go to page 10/);
});

test("the jump form accepts only whole page numbers inside the backend's total", () => {
  const Pager = load("../src/components/common/ListPagination.tsx");
  const calls = [];
  const tree = Pager({
    ...meta,
    page: 2,
    totalRecords: 100,
    onPage: (page) => calls.push(page),
  });
  const form = find(tree, (node) => node.type === "form");
  const field = find(form, (node) => node.type === "input");
  assert.equal(field.props.min, 1);
  assert.equal(field.props.max, 10);
  assert.equal(field.props.defaultValue, 2);
  let prevented = false;
  const submit = (value) =>
    form.props.onSubmit({
      preventDefault() {
        prevented = true;
      },
      currentTarget: { elements: { namedItem: () => ({ value }) } },
    });
  submit("8");
  assert.equal(prevented, true);
  for (const value of [
    "",
    "0",
    "-1",
    "11",
    "1.5",
    "not a number",
    "Infinity",
    "2",
  ])
    submit(value);
  assert.deepEqual(calls, [8]);
  const narrowed = Pager({
    ...meta,
    page: 1,
    totalRecords: 23,
    onPage: (page) => calls.push(page),
  });
  assert.equal(find(narrowed, (node) => node.type === "input").props.max, 3);
});

test("loading and edit locks disable page jumps while keeping displayed totals when only editing", () => {
  const Pager = load("../src/components/common/ListPagination.tsx");
  for (const lock of [{ busy: true }, { disabled: true }]) {
    const calls = [];
    const tree = Pager({
      ...meta,
      page: 2,
      totalRecords: 100,
      count: 10,
      ...lock,
      onPage: (page) => calls.push(page),
    });
    const button = find(
      tree,
      (node) => node.props?.["aria-label"] === "Go to page 10",
    );
    assert.equal(button.props.disabled, true);
    button.props.onClick();
    const form = find(tree, (node) => node.type === "form");
    assert.equal(
      find(form, (node) => node.type === "input").props.disabled,
      true,
    );
    form.props.onSubmit({
      preventDefault() {},
      currentTarget: { elements: { namedItem: () => ({ value: "8" }) } },
    });
    assert.deepEqual(calls, []);
    if (!lock.busy)
      assert.match(renderToStaticMarkup(tree), /Showing 11–20 of 100/);
  }
});

test("unknown totals retain Previous and Next without inventing numbered pages or a jump limit", () => {
  const Pager = load("../src/components/common/ListPagination.tsx");
  const calls = [];
  const tree = Pager({
    ...meta,
    page: 2,
    totalRecords: null,
    moreRecords: true,
    onPage: (page) => calls.push(page),
  });
  assert.equal(
    find(tree, (node) => node.type === "form"),
    null,
  );
  assert.equal(
    find(tree, (node) => node.props?.["aria-current"] === "page"),
    null,
  );
  find(
    tree,
    (node) => node.props?.["aria-label"] === "Next page",
  ).props.onClick();
  assert.deepEqual(calls, [3]);
});

const record = {
  id: 9,
  email: "staff@example.test",
  name: "Enquirer",
  phone: "9000000000",
  enquirer_type: "student",
  message: "A question",
};
const adapters = [
  [
    "mentor directory",
    "mentor",
    (api) => api.getDirectoryPage({ page: 2, per_page: 10, sort: "id" }),
  ],
  ["mentor comments", "mentor", (api) => api.getMentorComments(24, 2)],
  ["reference lists", "mentor", (api) => api.getReferencePage("courses", 2)],
  ["enquiries", "enquiry", (api) => api.getAll(2)],
  ["enquiry statuses", "enquiry", (api) => api.getStatuses(2)],
  ["enquiry history", "enquiry", (api) => api.getHistory(9, 2)],
  ["staff", "staff", (api) => api.getAll(2)],
  ["posts", "student", (api) => api.getPostsPage(2)],
];
for (const [name, file, call] of adapters)
  test(`${name} preserves the backend total, including zero and filtered counts`, async () => {
    let total = 23;
    const api = load(`../src/services/${file}.service.ts`, {
      get: async () => ({
        data: {
          data: total ? [record] : [],
          info: {
            page: 2,
            per_page: 10,
            more_records: true,
            total_records: total,
          },
        },
      }),
    });
    let result = await call(api);
    assert.equal(result.totalRecords, 23);
    assert.equal(result.page, 2);
    assert.equal(result.perPage, 10);
    total = 0;
    result = await call(api);
    assert.equal(result.totalRecords, 0);
    total = undefined;
    result = await call(api);
    assert.equal(result.totalRecords, null);
  });
