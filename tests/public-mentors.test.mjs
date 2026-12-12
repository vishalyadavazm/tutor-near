import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import { API } from "../src/constants/api.ts";
import { formatExperience, toDisplayTeacherFromPublic } from "../src/utils/teacherDisplay.ts";
import { getFeaturedCourses, teacherBrowseHref, testSeriesBrowseHref } from "../src/lib/homepage.ts";

const mentor = {
  id: 24, first_name: "Asha", last_name: "Singh", total_rating: 4.8, rating_count: 50, total_likes: 31,
  profile: {
    profile_pic: null, banner: null, expertise: "Physics", about: "Experienced physics teacher.",
    city: "Jaipur", state: "Rajasthan", total_expierence_in_years: 6, is_available: false,
    courses_can_teach: [{ id: 1, name: "Class 10 Physics" }], highest_qualification: [{ id: 2, name: "M.Sc." }],
    teaching_modes: [{ id: 1, name: "Online" }],
  },
};

function compile(path) {
  return ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
}

test("top mentors use an anonymous client and the backend's weighted ranking", async () => {
  const exports = {};
  let clientOptions;
  let request;
  vm.runInNewContext(compile("../src/services/public-mentor.service.ts"), {
    exports, process: { env: { NEXT_PUBLIC_API_URL: "https://example.test/v1/api" } },
    require(name) {
      if (name === "@/constants/api") return { API };
      if (name === "axios") return { create(options) {
        clientOptions = options;
        return { async get(path, config) { request = { path, ...config }; return { data: { data: [mentor], info: { total_records: 42 } } }; } };
      } };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  const signal = new AbortController().signal;
  assert.deepEqual(await exports.getTopMentors(signal), [mentor]);
  assert.equal(clientOptions.withCredentials, false);
  assert.equal(clientOptions.headers, undefined);
  assert.equal(clientOptions.baseURL, "https://example.test/v1/api");
  assert.equal(request.path, "/open/mentors");
  assert.equal(request.params.page, 1);
  assert.equal(request.params.per_page, 9);
  assert.equal(request.params.sort, "-top,-total_likes,id");
  assert.equal(request.signal, signal);
  const page = await exports.getTopMentorsPage(signal, 1);
  assert.equal(request.params.per_page, 1);
  assert.equal(page.totalRecords, 42);
  assert.deepEqual(page.mentors, [mentor]);
});

test("public cards map the limited response without private contact fields", () => {
  const teacher = toDisplayTeacherFromPublic(mentor);
  assert.equal(teacher.id, 24);
  assert.equal(teacher.name, "Asha Singh");
  assert.equal(teacher.rating, 4.8);
  assert.equal(teacher.reviewCount, 50);
  assert.equal(teacher.totalLikes, 31);
  assert.equal(teacher.verified, true);
  assert.equal(teacher.isAvailable, false);
  assert.deepEqual(teacher.courses, ["Class 10 Physics"]);
  assert.deepEqual(teacher.qualifications, ["M.Sc."]);
  assert.deepEqual(teacher.teachingModes, ["Online"]);
  assert.equal(teacher.country, "");
  assert.equal(teacher.email, undefined);
  assert.equal(teacher.phone, undefined);
});

test("unrated or unnamed public mentors have accurate card fallbacks", () => {
  const teacher = toDisplayTeacherFromPublic({ ...mentor, first_name: "", last_name: null, total_rating: 0, rating_count: 0 });
  assert.equal(teacher.name, "Tutor");
  assert.equal(teacher.rating, null);
});

const homeCode = compile("../src/components/home/HomePage.tsx");
const homeTestsCode = compile("../src/components/home/HomeTestSeries.tsx");

function homeTestsModule() {
  const exports = {};
  vm.runInNewContext(homeTestsCode, {
    exports,
    require(name) {
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name.startsWith("react-icons/")) return new Proxy({}, { get: () => () => null });
      if (name === "next/link") return ({ children, ...props }) => React.createElement("a", props, children);
      throw Error(name);
    },
  });
  return exports;
}

async function renderHomepage({ authenticated = false, mentors = [mentor], error = false, posts } = {}) {
  const exports = {};
  const states = [];
  const effects = [];
  const calls = { mentors: 0, posts: 0 };
  let cursor = 0;
  let firstRender = true;
  const icons = new Proxy({}, { get: () => () => null });
  vm.runInNewContext(homeCode, {
    exports, AbortController, URLSearchParams,
    require(name) {
      if (name === "@/components/common/AccountActions") return () => null;
      if (name === "@/components/home/HomeTestSeries") return homeTestsModule();
      if (name === "react") return {
        ...React,
        useState(initial) {
          const index = cursor++;
          if (!(index in states)) states[index] = initial;
          return [states[index], (value) => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
        },
        useEffect(effect) { if (firstRender) effects.push(effect); },
        useSyncExternalStore: (_subscribe, snapshot) => snapshot?.name === "getIsTeacherSnapshot" ? false : authenticated,
      };
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name.startsWith("react-icons/")) return icons;
      if (name === "next/link") return function MockLink({ children, ...props }) { return React.createElement("a", props, children); };
      if (name === "next/navigation") return { useRouter: () => ({}) };
      if (name === "@/utils/auth") return { getIsTeacherSnapshot: function getIsTeacherSnapshot() {} };
      if (name === "@/services/auth.service") return {};
      if (name === "@/lib/homepage") return { getFeaturedCourses, teacherBrowseHref, testSeriesBrowseHref };
      if (name === "@/services/public-mentor.service") return { async getTopMentors() {
        calls.mentors += 1;
        if (error) throw new Error("Temporarily unavailable");
        return mentors;
      } };
      if (name === "@/services/student.service") return { async getPosts() { calls.posts += 1; return posts ?? [{ id: 1, is_active: true, valid_uptp: null, created_t: "2026-12-01", title: "Current announcement" }]; } };
      if (name === "@/components/student/JobPostSlider") return function MockPosts({ posts }) { return React.createElement("div", null, posts.map((post) => React.createElement("p", { key: post.id }, post.title))); };
      if (name === "@/utils/teacherDisplay") return { formatExperience, toDisplayTeacherFromPublic };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  renderToStaticMarkup(React.createElement(exports.default));
  effects.forEach((effect) => effect());
  await new Promise((resolve) => setImmediate(resolve));
  cursor = 0;
  firstRender = false;
  return { html: renderToStaticMarkup(React.createElement(exports.default)), calls };
}

test("guests see real top mentors and login links without requesting authenticated posts", async () => {
  const { html, calls } = await renderHomepage();
  assert.equal(calls.mentors, 1);
  assert.equal(calls.posts, 0);
  assert.match(html, /Top-rated tutors/);
  assert.match(html, /id="test-series"/);
  assert.match(html, /Timed practice|Save and resume|Results and leaderboards/);
  assert.match(html, /href="\/login\?next=%2Ftest-series"[^>]*>Sign in to explore tests/);
  assert.match(html, /Asha Singh/);
  assert.match(html, /Currently unavailable/);
  assert.match(html, /href="\/login\?next=%2Fteacher%2F24"[^>]*>Sign in to view profile/);
  assert.match(html, /href="\/login\?next=%2Fstudent"[^>]*>Sign in to view more tutors/);
  assert.doesNotMatch(html, /href="\/teacher\/24"/);
  assert.doesNotMatch(html, /Featured job posts/);
});

test("signed-in visitors retain full-profile and directory links plus job posts", async () => {
  const { html, calls } = await renderHomepage({ authenticated: true });
  assert.equal(calls.posts, 1);
  assert.match(html, /href="\/teacher\/24"[^>]*>View Profile/);
  assert.match(html, /href="\/student"[^>]*>View all tutors/);
  assert.match(html, /Featured job posts/);
  assert.match(html, /href="\/test-series"[^>]*>Explore test series/);
});

test("a public API failure stays on the homepage with a retry option", async () => {
  const { html, calls } = await renderHomepage({ error: true });
  assert.equal(calls.posts, 0);
  assert.match(html, /couldn&#x27;t load tutors/);
  assert.match(html, /Try again/);
  assert.doesNotMatch(html, /Asha Singh/);
});

test("an empty public response shows an honest empty state", async () => {
  const { html } = await renderHomepage({ mentors: [] });
  assert.match(html, /No tutor profiles are available yet/);
  assert.doesNotMatch(html, /Asha Singh/);
});

test("homepage subjects come from the returned mentors, not sample trending searches", async () => {
  const { html } = await renderHomepage();
  assert.match(html, /Courses taught by our featured teachers/);
  assert.match(html, /Class 10 Physics/);
  assert.match(html, /href="\/login\?next=%2Fstudent%3Fsearch%3DClass%2B10%2BPhysics"/);
  assert.doesNotMatch(html, /Sunita Verma|50,000|8,200|25,000|GMAT Prep|French Language/);
});

test("homepage navigation has section targets, one main heading and role-specific registration links", async () => {
  const { html } = await renderHomepage();
  for (const id of ["main-content", "tutors", "test-series", "how-it-works", "teach", "faqs"]) assert.ok(html.includes(`id="${id}"`));
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /href="\/register\?role=teacher"/);
  assert.match(html, /href="\/register\?role=student"/);
  assert.match(html, /aria-label="Open navigation"/);
  assert.doesNotMatch(html, /Scholarship|Payout FAQ|free demo|48 hours/);
});

test("inactive and expired announcements are excluded", async () => {
  const { html } = await renderHomepage({ authenticated: true, posts: [
    { id: 1, is_active: false, title: "Inactive announcement" },
    { id: 2, is_active: true, valid_uptp: "2000-01-01", title: "Expired announcement" },
    { id: 3, is_active: true, valid_uptp: null, title: "Current announcement", created_t: "2026-12-01" },
  ] });
  assert.match(html, /Current announcement/);
  assert.doesNotMatch(html, /Inactive announcement|Expired announcement/);
});

test("course suggestions are unique and bounded", () => {
  const teachers = [{ courses: ["Physics", "Physics", "English"] }, { courses: Array.from({ length: 20 }, (_, index) => `Course ${index}`) }];
  const courses = getFeaturedCourses(teachers);
  assert.equal(courses.length, 8);
  assert.deepEqual(courses.slice(0, 2), ["Physics", "English"]);
});

test("login continuation accepts teacher routes and preserves searches without external redirects", () => {
  const code = compile("../src/utils/auth.ts");
  for (const [next, expected] of [
    ["/student?search=Physics&city=Delhi", "/student?search=Physics&city=Delhi"],
    ["/teacher/24", "/teacher/24"],
    ["/test-series", "/test-series"],
    ["/test-series/../../admin", "/student"],
    ["/test-series//example.test", "/student"],
    ["https://example.test", "/student"],
    ["//example.test", "/student"],
    ["/student/../../admin", "/student"],
    ["/admin/dashboard", "/student"],
  ]) {
    const exports = {};
    let destination;
    vm.runInNewContext(code, {
      exports, URLSearchParams, window: { location: { search: `?next=${encodeURIComponent(next)}` } },
      localStorage: { getItem: () => "student" },
      require(name) { if (name === "@/utils/account") return { ACCOUNT_PROFILE_KEY: "accountProfile" }; throw new Error(name); },
    });
    exports.redirectByRole({ push: (path) => { destination = path; } });
    assert.equal(destination, expected);
  }
});

test("test series login continuation works for teachers and keeps administration redirects separate", () => {
  assert.equal(testSeriesBrowseHref(false), "/login?next=%2Ftest-series");
  assert.equal(testSeriesBrowseHref(true), "/test-series");
  for (const [role, expected] of [["teacher", "/test-series"], ["student", "/test-series"], ["admin", "/admin/dashboard"], ["staff", "/admin/dashboard"]]) {
    const exports = {};
    let destination;
    vm.runInNewContext(compile("../src/utils/auth.ts"), {
      exports, URLSearchParams, window: { location: { search: "?next=%2Ftest-series" } },
      localStorage: { getItem: () => role },
      require(name) { if (name === "@/utils/account") return { ACCOUNT_PROFILE_KEY: "accountProfile" }; throw Error(name); },
    });
    exports.redirectByRole({ push: (path) => { destination = path; } });
    assert.equal(destination, expected);
  }
});

const showcaseCode = compile("../src/components/auth/AuthTeacherShowcase.tsx");

async function renderAuthShowcase({ mentors = [mentor], totalRecords = 42, error = false } = {}) {
  const exports = {};
  const states = [];
  const effects = [];
  let cursor = 0;
  let firstRender = true;
  let requestedLimit;
  let requestedSignal;
  vm.runInNewContext(showcaseCode, {
    exports, AbortController,
    require(name) {
      if (name === "react") return {
        ...React,
        useState(initial) {
          const index = cursor++;
          if (!(index in states)) states[index] = initial;
          return [states[index], (value) => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
        },
        useEffect(effect) { if (firstRender) effects.push(effect); },
      };
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name.startsWith("react-icons/")) return new Proxy({}, { get: () => () => null });
      if (name === "next/link") return function MockLink({ children, ...props }) { return React.createElement("a", props, children); };
      if (name === "@/utils/teacherDisplay") return { formatExperience, toDisplayTeacherFromPublic };
      if (name === "@/services/public-mentor.service") return { async getTopMentorsPage(signal, limit) {
        requestedSignal = signal; requestedLimit = limit;
        if (error) throw new Error("Temporarily unavailable");
        return { mentors, totalRecords };
      } };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  const loadingHtml = renderToStaticMarkup(React.createElement(exports.default));
  effects.forEach((effect) => effect());
  await new Promise((resolve) => setImmediate(resolve));
  firstRender = false;
  cursor = 0;
  return { html: renderToStaticMarkup(React.createElement(exports.default)), loadingHtml, requestedLimit, requestedSignal };
}

test("authentication pages show an actual teacher and backend total instead of invented statistics", async () => {
  const { html, loadingHtml, requestedLimit, requestedSignal } = await renderAuthShowcase({ mentors: [{
    ...mentor, profile: { ...mentor.profile, profile_pic: "https://example.test/teacher-photo.jpg", banner: "https://example.test/unrelated-banner.jpg" },
  }] });
  assert.equal(requestedLimit, 1);
  assert.ok(requestedSignal instanceof AbortSignal);
  for (const text of ["Asha Singh", "Physics", "4.8", "50 ratings", "6+ years experience", "Jaipur, Rajasthan", "Class 10 Physics", "M.Sc.", "Online", "Currently unavailable", "42 verified teachers"]) assert.ok(html.includes(text), text);
  assert.match(html, /href="\/#tutors"/);
  assert.match(html, /src="https:\/\/example.test\/teacher-photo.jpg"/);
  assert.doesNotMatch(html, /unrelated-banner\.jpg/);
  assert.doesNotMatch(html, /Priya Sharma|50K\+|8K\+|200\+|1,200|₹|\/hr|2\.1 km|Available to teach/);
  assert.match(loadingHtml, /Loading teacher preview/);
  assert.doesNotMatch(loadingHtml, /42 verified teachers|Asha Singh/);
});

test("authentication previews keep empty and error states free of sample teacher data", async () => {
  const empty = await renderAuthShowcase({ mentors: [], totalRecords: 0 });
  assert.match(empty.html, /Teacher profiles will appear here when available/);
  assert.match(empty.html, /0 verified teachers/);
  const failed = await renderAuthShowcase({ error: true });
  assert.match(failed.html, /Teacher preview is unavailable/);
  assert.match(failed.html, /Try again/);
  assert.doesNotMatch(failed.html, /Asha Singh|42 verified teachers/);
});

test("authentication previews do not invent ratings or a missing teacher count", async () => {
  const { html } = await renderAuthShowcase({ mentors: [{ ...mentor, total_rating: 0, rating_count: 0 }], totalRecords: null });
  assert.match(html, /No ratings yet/);
  assert.doesNotMatch(html, /42 verified teachers|0 ratings|4\.8/);
});
