import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { API } from "../src/constants/api.ts";
import { buildMentorVerificationParams } from "../src/lib/mentor-verification.ts";
import { buildMentorDirectoryParams } from "../src/lib/mentor-directory.ts";
import { toDisplayTeacher, toDisplayTeacherFromDirectory } from "../src/utils/teacherDisplay.ts";

const query = { status: "pending", searchField: "first_name", search: "", page: 1 };

test("the review queue requests pending profiles from the backend", () => {
  assert.deepEqual(buildMentorVerificationParams(query), {
    page: 1, per_page: 10, sort: "id", filter: "is_verified:eq:false",
  });
});

test("verified and all filters preserve backend pagination", () => {
  assert.equal(buildMentorVerificationParams({ ...query, status: "verified", page: 4 }).filter, "is_verified:eq:true");
  assert.deepEqual(buildMentorVerificationParams({ ...query, status: "all", page: 4 }), {
    page: 4, per_page: 10, sort: "id",
  });
});

test("admin searches combine identity and verification filters", () => {
  assert.equal(buildMentorVerificationParams({ ...query, searchField: "email", search: " asha@example.com " }).filter,
    "is_verified:eq:false,email:contains:asha@example.com");
  assert.throws(() => buildMentorVerificationParams({ ...query, search: "Asha,is_verified:eq:true" }), /commas or colons/);
});

const profile = {
  id: 900,
  user: { id: 24, first_name: "Asha", last_name: "Singh" },
  identity_verification_name: { id: 2, name: "ID card" },
  courses_can_teach: [],
  highest_qualification: [],
};

test("an uploaded document does not give an unverified teacher a badge", () => {
  const pending = { ...profile, is_verified: false };
  assert.equal(toDisplayTeacher(pending).verified, false);
  assert.equal(toDisplayTeacherFromDirectory({ id: 24, profile: pending }).verified, false);
});

test("admin verification gives a badge independently of the document type", () => {
  const verified = { ...profile, is_verified: true, identity_verification_name: null };
  assert.equal(toDisplayTeacher(verified).verified, true);
  assert.equal(toDisplayTeacherFromDirectory({ id: 24, profile: verified }).verified, true);
});

// Isolate the real service from browser storage and HTTP; no backend records are changed.
const compiledService = ts.transpileModule(
  readFileSync(new URL("../src/services/mentor.service.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } },
).outputText;

function serviceWithApi(api) {
  const exports = {};
  vm.runInNewContext(compiledService, {
    exports,
    FormData,
    Blob,
    require(name) {
      if (name === "@/lib/axios") return api;
      if (name === "@/constants/api") return { API };
      if (name === "axios") return { isAxiosError: (error) => error?.isAxiosError === true };
      throw new Error(`Unexpected service dependency: ${name}`);
    },
  });
  return exports.default;
}

test("first-name and last-name searches each make one paginated backend request", async () => {
  const calls = [];
  const controller = new AbortController();
  const service = serviceWithApi({ get: async (path, options) => {
    calls.push({ path, options });
    return { data: { data: [], info: { more_records: false } } };
  } });
  for (const searchField of ["first_name", "last_name"]) {
    const params = buildMentorDirectoryParams({ searchField, searchText: "Singh", city: "Delhi", locationField: "state", courses: [], experience: "", sort: "relevant" }, 2);
    await service.getDirectoryPage(params, controller.signal);
    assert.equal(calls.length, searchField === "first_name" ? 1 : 2);
    assert.equal(calls.at(-1).path, "/mentor/all");
    assert.equal(calls.at(-1).options.params.filter, `${searchField}:contains:Singh,state:contains:Delhi`);
    assert.equal(calls.at(-1).options.params.page, 2);
    assert.equal(calls.at(-1).options.signal, controller.signal);
  }
});

test("verify and unverify PATCH the mentor user endpoint with a boolean body", async () => {
  const requests = [];
  const service = serviceWithApi({
    patch: async (path, body) => { requests.push({ path, body: JSON.parse(JSON.stringify(body)) }); },
  });
  await service.setVerification(24, true);
  await service.setVerification(24, false);
  assert.deepEqual(requests, [
    { path: "/mentor/verify/24", body: { is_verified: true } },
    { path: "/mentor/verify/24", body: { is_verified: false } },
  ]);
});

test("verification surfaces backend permission and missing-profile errors", async () => {
  for (const message of ["Only admin users can perform this action.", "Mentor profile not found"]) {
    const service = serviceWithApi({
      patch: async () => { throw { isAxiosError: true, response: { data: { error: message } } }; },
    });
    await assert.rejects(service.setVerification(24, true), { message });
  }
});

test("private identity documents use the authenticated API client and blob response", async () => {
  const requests = [];
  const document = new Blob(["document"], { type: "application/pdf" });
  const service = serviceWithApi({
    get: async (path, options) => {
      requests.push({ path, options: JSON.parse(JSON.stringify(options)) });
      return { data: document };
    },
  });
  assert.equal(await service.downloadIdentityDocument(24), document);
  assert.deepEqual(requests, [{ path: "/mentor/document/24", options: { responseType: "blob" } }]);
});

test("enquiry mentor lookup uses the mentor user ID and forwards cancellation", async () => {
  const controller = new AbortController();
  const mentor = { id: 24, phone: "9876543210", profile: { id: 900, temp_address: "Delhi" } };
  const service = serviceWithApi({
    get: async (path, options) => {
      assert.equal(path, "/mentor/all");
      assert.deepEqual(JSON.parse(JSON.stringify(options.params)), { filter: "id:eq:24" });
      assert.equal(options.signal, controller.signal);
      return { data: { data: [{ id: 900 }, mentor] } };
    },
  });
  assert.equal(await service.getProfileById(24, controller.signal), mentor);
});

test("teacher profile saves serialize both availability values, including false", async () => {
  const requests = [];
  const service = serviceWithApi({
    post: async (path, body) => {
      requests.push({ method: "POST", path, available: body.get("is_available") });
      return { data: {} };
    },
    patch: async (path, body) => {
      requests.push({ method: "PATCH", path, available: body.get("is_available") });
      return { data: {} };
    },
  });
  const payload = {
    gender: "Male", date_of_birth: "1998-07-02", temp_address: "Delhi", permanent_address: "Delhi",
    city: "Delhi", state: "Delhi", country: "India", total_expierence_in_years: 5,
    expertise: "Teaching", about: "Experienced teacher", courses_can_teach: [10], highest_qualification: [7],
  };
  for (const is_available of [true, false]) {
    await service.createProfile({ ...payload, is_available });
    await service.updateProfile(9, { ...payload, is_available });
  }
  await service.updateProfile(9, payload);
  assert.deepEqual(requests, [
    { method: "POST", path: "/mentor/profile", available: "true" },
    { method: "PATCH", path: "/mentor/profile/9", available: "true" },
    { method: "POST", path: "/mentor/profile", available: "false" },
    { method: "PATCH", path: "/mentor/profile/9", available: "false" },
    { method: "PATCH", path: "/mentor/profile/9", available: null },
  ]);
});

const teacherPayload = {
  gender: "Male", date_of_birth: "1998-07-02", temp_address: "Delhi", permanent_address: "Delhi",
  city: "Delhi", state: "Delhi", country: "India", total_expierence_in_years: 5,
  expertise: "Teaching", about: "Experienced teacher", courses_can_teach: [10], highest_qualification: [7],
};

test("teaching-mode lookups load every API page", async () => {
  const pages = [];
  const controller = new AbortController();
  const service = serviceWithApi({ get: async (path, options) => {
    assert.equal(path, "/common/teachingmode");
    assert.equal(options.signal, controller.signal);
    pages.push(options.params.page);
    return { data: { data: [{ id: options.params.page, name: options.params.page === 1 ? "Online" : "Home Tuition" }], info: { more_records: options.params.page === 1 } } };
  } });
  const modes = await service.getTeachingModes(controller.signal);
  assert.deepEqual(JSON.parse(JSON.stringify(modes)), [{ id: 1, name: "Online" }, { id: 2, name: "Home Tuition" }]);
  assert.deepEqual(pages, [1, 2]);
});

test("admin teaching-mode CRUD uses the lookup endpoint and name-only body", async () => {
  const requests = [];
  const service = serviceWithApi({
    post: async (path, body) => { requests.push(["POST", path, JSON.parse(JSON.stringify(body))]); return { data: {} }; },
    patch: async (path, body) => { requests.push(["PATCH", path, JSON.parse(JSON.stringify(body))]); return { data: {} }; },
    delete: async (path) => { requests.push(["DELETE", path]); return { data: {} }; },
  });
  await service.createTeachingMode({ name: "Online" });
  await service.updateTeachingMode(2, { name: "Home Tuition" });
  await service.deleteTeachingMode(2);
  assert.deepEqual(requests, [["POST", "/common/teachingmode", { name: "Online" }], ["PATCH", "/common/teachingmode/2", { name: "Home Tuition" }], ["DELETE", "/common/teachingmode/2"]]);
});

test("teacher profile creation and updates serialize mode IDs as repeated multipart keys", async () => {
  const requests = [];
  const service = serviceWithApi({
    post: async (path, body) => { requests.push([path, body.getAll("teaching_modes")]); return { data: {} }; },
    patch: async (path, body) => { requests.push([path, body.getAll("teaching_modes")]); return { data: {} }; },
  });
  await service.createProfile({ ...teacherPayload, teaching_modes: [1, 2] });
  await service.updateProfile(9, { ...teacherPayload, teaching_modes: [2, 4] });
  assert.deepEqual(requests, [["/mentor/profile", ["1", "2"]], ["/mentor/profile/9", ["2", "4"]]]);
});

test("clearing modes uses an explicit JSON empty list", async () => {
  let sent;
  const service = serviceWithApi({ patch: async (path, body) => { sent = { path, body }; return { data: {} }; } });
  await service.updateProfile(9, { ...teacherPayload, teaching_modes: [] });
  assert.equal(sent.path, "/mentor/profile/9");
  assert.equal(sent.body instanceof FormData, false);
  assert.deepEqual(sent.body.teaching_modes, []);
});

test("clearing modes alongside file uploads sends the explicit clear after multipart succeeds", async () => {
  const requests = [];
  const service = serviceWithApi({ patch: async (path, body) => {
    requests.push({ path, multipart: body instanceof FormData, modes: body instanceof FormData ? body.getAll("teaching_modes") : JSON.parse(JSON.stringify(body.teaching_modes)) });
    return { data: {} };
  } });
  await service.updateProfile(9, { ...teacherPayload, teaching_modes: [], banner: new Blob(["image"], { type: "image/png" }) });
  assert.deepEqual(requests, [{ path: "/mentor/profile/9", multipart: true, modes: [] }, { path: "/mentor/profile/9", multipart: false, modes: [] }]);
});

test("selected teaching modes from profile responses are retained for display", () => {
  const modes = [{ id: 1, name: "Online" }, { id: 2, name: "Home Tuition" }];
  const withModes = { ...profile, teaching_modes: modes };
  assert.deepEqual(toDisplayTeacher(withModes).teachingModes, ["Online", "Home Tuition"]);
  assert.deepEqual(toDisplayTeacherFromDirectory({ id: 24, profile: withModes }).teachingModes, ["Online", "Home Tuition"]);
  assert.deepEqual(toDisplayTeacher(profile).teachingModes, []);
});

test("admin lookup pages request ten entries and retain backend totals for all three lookups", async () => {
  const endpoints = {
    courses: "/common/courses", qualifications: "/common/qualification", "teaching-modes": "/common/teachingmode",
  };
  for (const [type, endpoint] of Object.entries(endpoints)) {
    const controller = new AbortController();
    const calls = [];
    const service = serviceWithApi({ get: async (path, options) => {
      calls.push(path);
      assert.equal(options.signal, controller.signal);
      assert.deepEqual(JSON.parse(JSON.stringify(options.params)), { page: options.params.page, per_page: 10, sort: "id" });
      const page = options.params.page;
      const count = page === 1 ? 10 : 7;
      return { data: {
        data: Array.from({ length: count }, (_, index) => ({ id: (page - 1) * 10 + index + 1, name: "Lookup record" })),
        info: { page, per_page: 10, more_records: page === 1, total_records: 17 },
      } };
    } });
    const firstPage = await service.getReferencePage(type, 1, controller.signal);
    assert.equal(firstPage.records.length, 10);
    assert.equal(firstPage.totalRecords, 17);
    assert.equal(firstPage.moreRecords, true);
    const lastPage = await service.getReferencePage(type, 2, controller.signal);
    assert.equal(lastPage.page, 2);
    assert.equal(lastPage.perPage, 10);
    assert.equal(lastPage.records.length, 7);
    assert.equal(lastPage.records[0].id, 11);
    assert.equal(lastPage.totalRecords, 17);
    assert.equal(lastPage.moreRecords, false);
    assert.deepEqual(calls, [endpoint, endpoint]);
  }
});

test("empty lookup pages retain zero totals", async () => {
  const service = serviceWithApi({ get: async () => ({ data: { data: [], info: { page: 1, per_page: 10, more_records: false, total_records: 0 } } }) });
  const result = await service.getReferencePage("courses");
  assert.equal(result.records.length, 0);
  assert.equal(result.totalRecords, 0);
  assert.equal(result.moreRecords, false);
});

test("lookup search uses the correct backend name field and keeps search on later pages", async () => {
  for (const [type, field] of [["courses", "name"], ["qualifications", "degree_name"], ["teaching-modes", "name"]]) {
    const service = serviceWithApi({ get: async (path, options) => {
      assert.deepEqual(JSON.parse(JSON.stringify(options.params)), {
        page: 2, per_page: 10, sort: "id", filter: `${field}:contains:Online`,
      });
      return { data: { data: [{ id: 11, name: "Online" }], info: { page: 2, per_page: 10, more_records: false, total_records: 11 } } };
    } });
    const result = await service.getReferencePage(type, 2, undefined, "  Online  ");
    assert.equal(result.totalRecords, 11);
    assert.equal(result.page, 2);
  }
});

test("cleared lookup search omits the filter and requests unfiltered totals", async () => {
  const service = serviceWithApi({ get: async (path, options) => {
    assert.equal("filter" in options.params, false);
    assert.equal(options.params.page, 1);
    return { data: { data: [], info: { page: 1, per_page: 10, more_records: true, total_records: 17 } } };
  } });
  assert.equal((await service.getReferencePage("courses", 1, undefined, "  ")).totalRecords, 17);
});

test("lookup searches reject filter delimiters before sending a request", async () => {
  const service = serviceWithApi({ get: () => assert.fail("Unexpected request") });
  for (const query of ["name:contains:other", "Online,id:eq:1"]) {
    await assert.rejects(service.getReferencePage("teaching-modes", 1, undefined, query), /commas or colons/);
  }
});
