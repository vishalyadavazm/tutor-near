import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { ownsTest } from "../src/lib/test-series.ts";

const exports = {};
vm.runInNewContext(
  ts.transpileModule(
    readFileSync(
      new URL("../src/components/test-series/TestCreator.tsx", import.meta.url),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        target: ts.ScriptTarget.ES2020,
      },
    },
  ).outputText,
  {
    exports,
    require(name) {
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "next/link")
        return function Link({ children, ...props }) {
          return React.createElement("a", props, children);
        };
      if (name === "react-icons/fi")
        return { FiUser: () => null, FiArrowUpRight: () => null };
      throw new Error(name);
    },
  },
);
const creator = {
  id: 3,
  email: "teacher@mail.com",
  first_name: " Amit ",
  last_name: " Singh ",
  profile_type: "Teacher",
};
const html = (value) =>
  renderToStaticMarkup(
    React.createElement(exports.default, { creator: value }),
  );

test("the updated creator response shows the full name and teacher role with a user-ID profile link", () => {
  const markup = html(creator);
  assert.match(markup, /Created by/);
  assert.match(markup, /Amit Singh/);
  assert.match(markup, />Teacher</);
  assert.match(markup, /href="\/teacher\/3\?tab=tests"/);
  assert.match(markup, /View profile/);
  assert.doesNotMatch(markup, /teacher@mail.com/);
});

test("other profile types show their names and role without a teacher profile action", () => {
  for (const profile_type of [
    "Admin",
    "Staff",
    "Student",
    "Parent",
    "",
    null,
    "Teacher Assistant",
  ]) {
    const markup = html({ ...creator, profile_type });
    assert.match(markup, /Amit Singh/);
    assert.doesNotMatch(markup, /<a|View profile|teacher@mail.com/);
  }
});

test("partial names work and email-only legacy responses never expose an email fallback", () => {
  assert.match(html({ ...creator, last_name: null }), />Amit</);
  assert.match(html({ ...creator, first_name: "" }), />Singh</);
  for (const value of [
    { id: 3, email: creator.email },
    { id: 3, name: creator.email },
    { ...creator, first_name: null, last_name: null },
  ]) {
    assert.doesNotMatch(html(value), /teacher@mail.com/);
  }
  assert.equal(html(null), "");
  assert.equal(html(undefined), "");
});

test("teacher profile links require a valid positive user ID and normalize role casing", () => {
  assert.match(
    html({ ...creator, profile_type: " teacher " }),
    /href="\/teacher\/3\?tab=tests"/,
  );
  for (const id of [0, -1, NaN, 1.5, undefined, "3"]) {
    assert.doesNotMatch(html({ ...creator, id }), /<a|View profile/);
  }
});

test("creator ownership accepts the new email field while account ID remains authoritative", () => {
  const series = { created_by: creator };
  assert.equal(ownsTest(series, "", 3), true);
  assert.equal(ownsTest(series, "teacher@mail.com", 4), false);
  assert.equal(ownsTest(series, " TEACHER@mail.com "), true);
  assert.equal(ownsTest(series, "Amit Singh"), false);
  assert.equal(
    ownsTest(
      {
        created_by: {
          ...creator,
          email: "another@mail.com",
          name: "teacher@mail.com",
        },
      },
      "teacher@mail.com",
    ),
    false,
  );
});

test("teacher profile routes resolve the test-series tab from the URL and default other links to overview", async () => {
  const page = {};
  vm.runInNewContext(
    ts.transpileModule(
      readFileSync(
        new URL("../src/app/teacher/[id]/page.tsx", import.meta.url),
        "utf8",
      ),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          target: ts.ScriptTarget.ES2020,
          esModuleInterop: true,
        },
      },
    ).outputText,
    {
      exports: page,
      require(name) {
        if (name === "react/jsx-runtime") return jsxRuntime;
        if (name === "@/components/teacher/TeacherPublicProfile")
          return function Profile() {
            return null;
          };
        throw new Error(name);
      },
    },
  );
  for (const tab of [
    "tests",
    "overview",
    undefined,
    "invalid",
    ["tests", "overview"],
  ]) {
    const result = await page.default({
      params: Promise.resolve({ id: "3" }),
      searchParams: Promise.resolve({ tab }),
    });
    assert.equal(result.props.teacherId, 3);
    assert.equal(
      result.props.initialTab,
      tab === "tests" ? "tests" : tab === "notes" ? "notes" : "overview",
    );
    assert.equal(result.key, tab === "tests" ? "3:tests" : tab === "notes" ? "3:notes" : "3:overview");
  }
});
