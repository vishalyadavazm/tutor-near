import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { getApiErrorMessage } from "../src/lib/api-error.ts";
import { parseCalendarDate } from "../src/lib/calendar.ts";
import { formatExperience } from "../src/utils/teacherDisplay.ts";

const compiled = ts.transpileModule(
  readFileSync(new URL("../src/components/admin/EnquiryMentorDetails.tsx", import.meta.url), "utf8"),
  { fileName: "EnquiryMentorDetails.tsx", compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } },
).outputText;

function components(role = "admin") {
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === "react") return { ...React, useSyncExternalStore: () => role };
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "react-icons/fi") return { FiChevronDown: () => null };
      if (name === "axios") return { isAxiosError: () => false };
      if (name === "@/services/mentor.service") return {};
      if (name === "@/lib/api-error") return { getApiErrorMessage };
      if (name === "@/lib/calendar") return { parseCalendarDate };
      if (name === "@/utils/teacherDisplay") return { formatExperience };
      if (name === "@/utils/auth") return {};
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  return exports;
}

const mentor = {
  id: 24, first_name: "Suresh", last_name: "Iyer", phone: "+919876543210", email: "suresh@example.test",
  profile: {
    id: 900, is_verified: true, is_available: true,
    temp_address: "12 Civil Lines", permanent_address: "34 Station Road",
    city: "Jaipur", state: "Rajasthan", country: "India", expertise: "Physics",
    total_expierence_in_years: 6, gender: "Male", date_of_birth: "1990-05-15",
    courses_can_teach: [{ id: 1, name: "Class 10 Physics" }], highest_qualification: [{ id: 2, name: "M.Sc. Physics" }],
    about: "Experienced physics mentor.",
  },
};

test("mentor details show account contact information and both full addresses", () => {
  const { MentorContactDetails } = components();
  const html = renderToStaticMarkup(React.createElement(MentorContactDetails, { mentor }));
  for (const text of ["Suresh Iyer", "12 Civil Lines", "34 Station Road", "Jaipur, Rajasthan, India", "Class 10 Physics", "M.Sc. Physics", "Experienced physics mentor.", "Verified mentor"]) assert.ok(html.includes(text));
  assert.match(html, /href="tel:\+919876543210"/);
  assert.match(html, /href="mailto:suresh@example.test"/);
});

test("a mentor without a profile still has their account contact details", () => {
  const { MentorContactDetails } = components();
  const html = renderToStaticMarkup(React.createElement(MentorContactDetails, { mentor: { ...mentor, profile: null } }));
  assert.match(html, /has not created a profile/);
  assert.match(html, /suresh@example.test/);
  assert.match(html, /\+919876543210/);
  assert.match(html, /Not provided/);
  assert.doesNotMatch(html, /Verified mentor/);
});

test("admin enquiries provide a collapsed mentor-details control", () => {
  const { default: EnquiryMentorDetails } = components("admin");
  const html = renderToStaticMarkup(React.createElement(EnquiryMentorDetails, { mentor: { id: 24, name: "Suresh Iyer" } }));
  assert.match(html, /View mentor details/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /12 Civil Lines/);
});

test("private mentor-details controls are hidden for staff, students, and signed-out users", () => {
  for (const role of ["staff", "student", "teacher", null]) {
    const { default: EnquiryMentorDetails } = components(role);
    assert.equal(renderToStaticMarkup(React.createElement(EnquiryMentorDetails, { mentor: { id: 24, name: "Suresh Iyer" } })), "");
  }
});
