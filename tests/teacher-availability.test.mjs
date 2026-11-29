import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { createElement } from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import clsx from "clsx";
import { toDisplayTeacher, toDisplayTeacherFromDirectory } from "../src/utils/teacherDisplay.ts";

const profile = {
  id: 900, is_verified: true,
  user: { id: 24, first_name: "Asha", last_name: "Singh" },
  courses_can_teach: [], highest_qualification: [],
};

test("unavailable API profiles stay readable and map to unavailable display data", () => {
  const unavailable = { ...profile, is_available: false };
  assert.equal(toDisplayTeacher(unavailable).isAvailable, false);
  const directoryTeacher = toDisplayTeacherFromDirectory({ id: 24, profile: unavailable });
  assert.notEqual(directoryTeacher, null);
  assert.equal(directoryTeacher.isAvailable, false);
});

test("available API profiles retain enabled enquiry eligibility", () => {
  const available = { ...profile, is_available: true };
  assert.equal(toDisplayTeacher(available).isAvailable, true);
  assert.equal(toDisplayTeacherFromDirectory({ id: 24, profile: available }).isAvailable, true);
});

test("older responses without an availability flag retain existing behaviour", () => {
  assert.equal(toDisplayTeacher(profile).isAvailable, true);
  assert.equal(toDisplayTeacherFromDirectory({ id: 24, profile }).isAvailable, true);
});

const exports = {};
const buttonCode = ts.transpileModule(
  readFileSync(new URL("../src/components/shared/TeacherEnquiryButton.tsx", import.meta.url), "utf8"),
  { fileName: "TeacherEnquiryButton.tsx", compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } },
).outputText;
vm.runInNewContext(buttonCode, {
  exports,
  require(name) {
    if (name === "react/jsx-runtime") return jsxRuntime;
    if (name === "clsx") return clsx;
    throw new Error(`Unexpected dependency: ${name}`);
  },
});
const TeacherEnquiryButton = exports.default;

test("unavailable enquiry buttons are disabled and explain their state", () => {
  const html = renderToStaticMarkup(createElement(TeacherEnquiryButton, { isAvailable: false }, "Send Inquiry"));
  assert.match(html, /disabled=""/);
  assert.match(html, /Currently unavailable/);
  assert.doesNotMatch(html, /Send Inquiry/);
});

test("available enquiry buttons preserve their label and action", () => {
  let calls = 0;
  const props = { isAvailable: true, onClick: () => { calls += 1; }, children: "Send Inquiry" };
  const html = renderToStaticMarkup(createElement(TeacherEnquiryButton, props));
  assert.doesNotMatch(html, /disabled=""/);
  assert.match(html, /Send Inquiry/);
  TeacherEnquiryButton(props).props.onClick({});
  assert.equal(calls, 1);
});

test("disabled or unavailable buttons do not invoke enquiry callbacks", () => {
  let calls = 0;
  for (const props of [{ isAvailable: false }, { isAvailable: true, disabled: true }]) {
    TeacherEnquiryButton({ ...props, onClick: () => { calls += 1; }, children: "Contact" }).props.onClick({});
  }
  assert.equal(calls, 0);
});
