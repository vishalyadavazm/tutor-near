import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import clsx from "clsx";
import { formatExperience, toDisplayTeacherFromDirectory } from "../src/utils/teacherDisplay.ts";

const mentor = {
  id: 24, first_name: "Asha", last_name: "Singh", total_rating: 4.5, rating_count: 2, total_likes: 1,
  is_mentor_contacted: false, enquiry_status: null,
  profile: { id: 900, is_available: true, is_verified: true, courses_can_teach: [], highest_qualification: [], about: "Physics teacher", expertise: "Physics" },
};
const paths = {
  "@/components/shared/TeacherEnquiryButton": "../src/components/shared/TeacherEnquiryButton.tsx",
  "@/components/shared/MentorEnquiryStatus": "../src/components/shared/MentorEnquiryStatus.tsx",
  "@/components/shared/ContactModal": "../src/components/shared/ContactModal.tsx",
};
const compiled = new Map();
function code(path) {
  if (!compiled.has(path)) compiled.set(path, ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    fileName: path, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  }).outputText);
  return compiled.get(path);
}

function harness(path, dependencies = {}) {
  const values = [];
  const effects = [];
  let cursor = 0;
  let firstRender = true;
  const react = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = typeof initial === "function" ? initial() : initial;
      return [values[index], (value) => { values[index] = typeof value === "function" ? value(values[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in values)) values[index] = { current: initial };
      return values[index];
    },
    useEffect(effect) { if (firstRender) effects.push(effect); },
    useSyncExternalStore: () => false,
  };
  function load(file) {
    const exports = {};
    vm.runInNewContext(code(file), {
      exports, Error,
      require(name) {
        if (name === "@/components/common/AccountActions") return () => null;
        if (name === "@/components/common/ListPagination") return () => null;
        if (name in dependencies) return dependencies[name];
        if (name === "./TeacherProfileTabs") return function ProfileTabs({ overview, reviews }) { return React.createElement(React.Fragment, null, overview, reviews); };
        if (name in paths) return load(paths[name]);
        if (name === "react") return react;
        if (name === "react/jsx-runtime") return jsxRuntime;
        if (name === "clsx") return clsx;
        if (name.startsWith("react-icons/")) return new Proxy({}, { get: () => () => null });
        if (name === "next/link" || name === "@/components/common/BackLink") return function MockLink({ children, ...props }) { return React.createElement("a", props, children); };
        if (name === "@/components/ui/Select") return function MockSelect() { return null; };
        if (name === "@/utils/teacherDisplay") return { formatExperience, toDisplayTeacherFromDirectory };
        if (name === "@/utils/auth") return { getRole: () => "student" };
        if (name === "@/lib/notifications") return { notifySuccess() {} };
        if (name === "@/services/auth.service" || name === "@/services/student.service" || name === "@/services/enquiry.service") return {};
        throw new Error(`Unexpected dependency: ${name}`);
      },
    });
    return exports;
  }
  const Component = load(path).default;
  return {
    html(props) { cursor = 0; return renderToStaticMarkup(React.createElement(Component, props)); },
    tree(props) { cursor = 0; firstRender = false; return Component(props); },
    async flush() { effects.forEach((effect) => effect()); await new Promise((resolve) => setImmediate(resolve)); firstRender = false; },
  };
}

async function profileHtml(record) {
  const view = harness("../src/components/teacher/TeacherPublicProfile.tsx", {
    "@/services/mentor.service": {
      async getProfileById() { return record; },
      async getAllProfiles() { return []; },
      async getMentorComments() { return { comments: [], page: 1, moreRecords: false }; },
    },
  });
  view.html({ teacherId: 24 });
  await view.flush();
  return view.html({ teacherId: 24 });
}

test("a student who has not contacted a teacher sees enquiry actions without a status", async () => {
  const html = await profileHtml(mentor);
  assert.match(html, /Send Inquiry/);
  assert.doesNotMatch(html, /Enquiry status|View my enquiries/);
});

test("the teacher profile passes the teacher user ID and name to published tests, not the profile record ID", async () => {
  const view = harness("../src/components/teacher/TeacherPublicProfile.tsx", {
    "@/services/mentor.service": {
      async getProfileById() { return mentor; },
      async getAllProfiles() { return []; },
      async getMentorComments() { return { comments: [], page: 1, moreRecords: false }; },
    },
    "./TeacherProfileTabs": function TeacherTests(props) { return React.createElement("section", { "data-teacher-id": props.teacherId, "data-teacher-name": props.teacherName, "data-initial-tab": props.initialTab }); },
  });
  view.html({ teacherId: 24, initialTab: "tests" });
  await view.flush();
  const markup = view.html({ teacherId: 24, initialTab: "tests" });
  assert.match(markup, /data-teacher-id="24"/);
  assert.match(markup, /data-teacher-name="Asha Singh"/);
  assert.match(markup, /data-initial-tab="tests"/);
  assert.doesNotMatch(markup, /data-teacher-id="900"/);
});

test("contacted teachers show the returned status in desktop and mobile contact areas", async () => {
  const html = await profileHtml({ ...mentor, is_mentor_contacted: true, enquiry_status: "In Progress" });
  assert.equal((html.match(/Enquiry status/g) ?? []).length, 3);
  assert.equal((html.match(/In Progress/g) ?? []).length, 3);
  assert.match(html, /href="\/student\/enquiries"/);
  assert.doesNotMatch(html, /Send Inquiry/);
});

test("an existing enquiry remains visible when the teacher becomes unavailable", async () => {
  const html = await profileHtml({ ...mentor, is_mentor_contacted: true, enquiry_status: "Closed", profile: { ...mentor.profile, is_available: false } });
  assert.match(html, /Enquiry status/);
  assert.match(html, /Closed/);
  assert.doesNotMatch(html, /Send Inquiry/);
});

test("a missing status does not invent an enquiry state or allow a duplicate", async () => {
  const html = await profileHtml({ ...mentor, is_mentor_contacted: true });
  assert.match(html, /Status unavailable/);
  assert.doesNotMatch(html, /Send Inquiry/);
});

function find(element, predicate) {
  if (!element || typeof element !== "object") return null;
  if (Array.isArray(element)) return element.map((child) => find(child, predicate)).find(Boolean) ?? null;
  if (predicate(element)) return element;
  return find(element.props?.children, predicate);
}

function filledModal(latest, create) {
  const contacted = [];
  const view = harness("../src/components/shared/ContactModal.tsx", {
    "@/services/mentor.service": { getProfileById: latest },
    "@/services/enquiry.service": { create },
  });
  const props = { teacher: toDisplayTeacherFromDirectory(mentor), onClose() {}, onContacted: (status) => contacted.push(status) };
  const tree = view.tree(props);
  find(tree, (node) => node.props?.placeholder === "Enter your full name").props.onChange({ target: { value: "Student" } });
  find(tree, (node) => node.props?.type === "tel").props.onChange({ target: { value: "9876543210" } });
  find(tree, (node) => node.props?.["aria-label"] === "Grade / Class").props.onValueChange("Class 9 – 10 (Secondary)");
  find(tree, (node) => node.type === "textarea").props.onChange({ target: { value: "Please help with Physics." } });
  return { view, props, contacted, form: find(view.tree(props), (node) => node.type === "form") };
}

test("an enquiry sent in another tab is detected before posting again", async () => {
  let posts = 0;
  const modal = filledModal(async () => ({ ...mentor, is_mentor_contacted: true, enquiry_status: "Open" }), async () => { posts += 1; });
  await modal.form.props.onSubmit({ preventDefault() {} });
  assert.equal(posts, 0);
  assert.deepEqual(modal.contacted, ["Open"]);
  const html = modal.view.html(modal.props);
  assert.match(html, /already sent an enquiry/);
  assert.match(html, /Enquiry status/);
  assert.match(html, /Open/);
});

test("successful submission updates the profile once and repeated clicks cannot post twice", async () => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  let posts = 0;
  const modal = filledModal(async () => { await pending; return mentor; }, async () => { posts += 1; });
  const first = modal.form.props.onSubmit({ preventDefault() {} });
  await modal.form.props.onSubmit({ preventDefault() {} });
  release();
  await first;
  assert.equal(posts, 1);
  assert.deepEqual(modal.contacted, [null]);
  assert.match(modal.view.html(modal.props), /Inquiry Sent!/);
});

test("a failed submission does not mark the teacher as contacted", async () => {
  const modal = filledModal(async () => mentor, async () => { throw new Error("Could not send enquiry"); });
  await modal.form.props.onSubmit({ preventDefault() {} });
  assert.deepEqual(modal.contacted, []);
  const html = modal.view.html(modal.props);
  assert.match(html, /Could not send enquiry/);
  assert.doesNotMatch(html, /Inquiry Sent!/);
});
