import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const code = ts.transpileModule(
  readFileSync(
    new URL(
      "../src/components/teacher/TeacherProfileTabs.tsx",
      import.meta.url,
    ),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  },
).outputText;

function find(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node))
    return node.map((child) => find(child, predicate)).find(Boolean) ?? null;
  return predicate(node) ? node : find(node.props?.children, predicate);
}
function harness(initialTab) {
  const state = [];
  let cursor = 0;
  let canRead = true;
  let testRenders = 0;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require(name) {
      if (name === "react")
        return {
          useId: () => "teacher-profile",
          useState(initial) {
            const index = cursor++;
            if (!(index in state)) state[index] = initial;
            return [
              state[index],
              (value) => {
                state[index] = value;
              },
            ];
          },
        };
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "react-icons/fi")
        return {
          FiUser: () => null,
          FiBookOpen: () => null,
        };
      if (name === "@/components/test-series/PermissionsProvider")
        return { usePermissions: () => ({ error: "", can: () => canRead }) };
      if (name === "@/components/test-series/StudentTests")
        return {
          TeacherPublishedTests: function Tests({ teacherId, teacherName }) {
            testRenders += 1;
            return React.createElement(
              "div",
              { "data-teacher-id": teacherId },
              `${teacherName} tests`,
            );
          },
        };
      throw new Error(name);
    },
  });
  const props = {
    teacherId: 24,
    teacherName: "Asha Singh",
    initialTab,
    overview: React.createElement("p", null, "Teacher biography"),
    reviews: React.createElement("p", null, "Teacher reviews"),
  };
  const tree = () => {
    cursor = 0;
    return exports.default(props);
  };
  return {
    tree,
    html: () => renderToStaticMarkup(tree()),
    allow: (value) => {
      canRead = value;
    },
    click(key) {
      find(tree(), (node) => node.props?.["data-tab"] === key).props.onClick();
    },
    panel(key) {
      return find(
        tree(),
        (node) => node.props?.id === `teacher-profile-${key}-panel`,
      );
    },
    get testRenders() {
      return testRenders;
    },
  };
}

test("overview includes reviews in the same panel and tests load only after their separate tab is opened", () => {
  const view = harness();
  assert.equal(view.panel("overview").props.hidden, false);
  assert.equal(view.panel("tests").props.hidden, true);
  assert.equal(view.panel("reviews"), null);
  assert.equal(
    find(view.tree(), (node) => node.props?.["data-tab"] === "reviews"),
    null,
  );
  const overviewMarkup = renderToStaticMarkup(view.panel("overview"));
  assert.match(overviewMarkup, /Teacher biography/);
  assert.match(overviewMarkup, /Teacher reviews/);
  assert.doesNotMatch(view.html(), /Asha Singh tests/);
  assert.equal(view.testRenders, 0);
  view.click("tests");
  assert.equal(view.panel("tests").props.hidden, false);
  assert.equal(view.panel("overview").props.hidden, true);
  assert.match(view.html(), /data-teacher-id="24"/);
  assert.match(view.html(), /Asha Singh tests/);
});

test("a test-series profile link selects and loads tests immediately while respecting read permissions", () => {
  const view = harness("tests");
  assert.equal(view.panel("tests").props.hidden, false);
  assert.equal(view.panel("overview").props.hidden, true);
  assert.match(view.html(), /Asha Singh tests/);
  view.click("overview");
  assert.equal(view.panel("overview").props.hidden, false);
  view.allow(false);
  assert.equal(view.panel("tests"), null);

  const denied = harness("tests");
  denied.allow(false);
  assert.equal(denied.panel("overview").props.hidden, false);
  assert.doesNotMatch(denied.html(), /Asha Singh tests/);
  assert.equal(denied.testRenders, 0);
  denied.allow(true);
  assert.equal(denied.panel("tests").props.hidden, false);
});

test("test content remains mounted while hidden so search and pagination survive switching tabs", () => {
  const view = harness();
  view.click("tests");
  view.click("overview");
  assert.equal(view.panel("overview").props.hidden, false);
  assert.equal(view.panel("tests").props.hidden, true);
  assert.ok(view.panel("tests").props.children);
  assert.match(view.html(), /Asha Singh tests/);
  view.click("tests");
  assert.equal(view.panel("tests").props.children.props.teacherId, 24);
  assert.equal(view.panel("tests").props.hidden, false);
});

test("without test read access there is no test tab or mounted test content; revoking access returns to overview", () => {
  const view = harness();
  view.allow(false);
  assert.equal(view.panel("tests"), null);
  assert.doesNotMatch(view.html(), /Test series|Asha Singh tests/);
  assert.equal(view.testRenders, 0);
  view.allow(true);
  view.click("tests");
  view.allow(false);
  assert.equal(view.panel("tests"), null);
  assert.equal(view.panel("overview").props.hidden, false);
});

test("tabs support arrow, Home and End navigation with matching accessible panels and managed focus", () => {
  const view = harness();
  function press(from, key, expected) {
    let prevented = false;
    let focused = false;
    const tab = find(view.tree(), (node) => node.props?.["data-tab"] === from);
    const list = find(view.tree(), (node) => node.props?.role === "tablist");
    list.props.onKeyDown({
      key,
      target: { id: tab.props.id },
      preventDefault() {
        prevented = true;
      },
      currentTarget: {
        querySelector(selector) {
          assert.equal(selector, `[data-tab="${expected}"]`);
          return {
            focus() {
              focused = true;
            },
          };
        },
      },
    });
    assert.equal(prevented, true);
    assert.equal(focused, true);
    const active = find(
      view.tree(),
      (node) => node.props?.["data-tab"] === expected,
    );
    assert.equal(active.props["aria-selected"], true);
    assert.equal(active.props.tabIndex, 0);
    assert.equal(active.props["aria-controls"], view.panel(expected).props.id);
    assert.equal(
      view.panel(expected).props["aria-labelledby"],
      active.props.id,
    );
  }
  press("overview", "ArrowRight", "tests");
  press("tests", "ArrowRight", "overview");
  press("overview", "End", "tests");
  press("tests", "Home", "overview");
  press("overview", "ArrowLeft", "tests");
});
