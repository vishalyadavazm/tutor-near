import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { createSharedOptions } from "../src/lib/shared-options.ts";
import { collectAllOptions } from "../src/lib/collect-options.ts";
import { getApiErrorMessage } from "../src/lib/api-error.ts";
import { API } from "../src/constants/api.ts";

const tick = () => new Promise((resolve) => setImmediate(resolve));
const child = { id: 13, name: "SSC Pre", category: { id: 3, name: "SSC" }, is_active: true, created_by: { id: 7 } };
const plain = (value) => JSON.parse(JSON.stringify(value));
function compile(path) {
  return ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
}
function route(fetch, backend = "https://backend.example.test") {
  const exports = {};
  vm.runInNewContext(compile("../src/app/api/test-series/options/route.ts"), {
    exports, fetch, Request, Response, Headers, URL, AbortController, setTimeout, clearTimeout,
    process: { env: { BACKEND_URL: backend } },
    require(name) {
      if (name === "@/constants/api") return { API };
      if (name === "@/lib/api-error") return { getApiErrorMessage };
      if (name === "@/lib/collect-options") return { collectAllOptions };
      throw new Error(name);
    },
  });
  return exports.GET;
}
const request = (query = "kind=sub-categories", headers = { Cookie: "access_token=test-session" }) =>
  new Request(`http://localhost/api/test-series/options?${query}`, { headers });

test("one authenticated dropdown request aggregates backend pages and preserves filters", async () => {
  const calls = [];
  const get = route(async (url, config) => {
    calls.push({ url, config });
    const page = Number(url.searchParams.get("page"));
    return Response.json({ data: [{ ...child, id: page + 12 }],
      info: { page, per_page: 1, total_records: 3, more_records: page < 3 } });
  });
  const response = await get(request("kind=sub-categories&owner_id=7&category_id=3&active_only=true"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual((await response.json()).data.map((item) => item.id), [13, 14, 15]);
  assert.equal(calls.length, 3);
  for (const { url, config } of calls) {
    assert.equal(url.origin, "https://backend.example.test");
    assert.equal(url.pathname, "/v1/api/test-series/sub-categories");
    assert.equal(url.searchParams.get("per_page"), "200");
    assert.equal(url.searchParams.get("filter"), "created_by:eq:7,category:eq:3,is_active:eq:true");
    assert.equal(config.headers.get("Cookie"), "access_token=test-session");
    assert.equal(config.cache, "no-store");
    assert.equal(config.redirect, "manual");
  }
});

test("dropdown route refuses missing credentials and invalid or injected queries", async () => {
  let reads = 0;
  const get = route(async () => { reads++; });
  assert.equal((await get(request("kind=categories", {}))).status, 401);
  for (const query of ["kind=users", "kind=sub-categories&owner_id=0", "kind=sub-categories&category_id=3,created_by:eq:1",
    "kind=categories&url=https://evil.example", "kind=categories&kind=sub-categories", "kind=categories&owner_id=7"]) {
    assert.equal((await get(request(query))).status, 400, query);
  }
  assert.equal(reads, 0);
});

test("dropdown route forwards upstream 401/403/500 errors instead of caching a partial list", async () => {
  for (const status of [401, 403, 500]) {
    let reads = 0;
    const get = route(async () => { reads++; return Response.json({ error: "Backend denied this request." }, { status }); });
    const response = await get(request());
    assert.equal(response.status, status);
    assert.match((await response.json()).error, /Backend denied/);
    assert.equal(reads, 1);
  }
});

test("dropdown route honors bearer authentication and validates upstream page progress", async () => {
  let reads = 0;
  const get = route(async (_url, config) => {
    reads++;
    assert.equal(config.headers.get("Authorization"), "Bearer test-token");
    return Response.json({ data: [child], info: { page: reads, more_records: true } });
  });
  const response = await get(request("kind=sub-categories", { Authorization: "Bearer test-token" }));
  assert.equal(response.status, 502);
  assert.equal(reads, 2);
  assert.ok(!(await response.text()).includes("test-token"));
});

test("dropdown route reports missing configuration and aborts work when the caller leaves", async () => {
  let signal;
  assert.equal((await route(async () => {}, "")(request())).status, 503);
  const controller = new AbortController();
  const get = route(async (_url, config) => {
    signal = config.signal;
    controller.abort();
    return Response.json({ data: [child], info: { page: 1, more_records: true } });
  });
  const response = await get(new Request("http://localhost/api/test-series/options?kind=sub-categories", {
    headers: { Cookie: "access_token=test" }, signal: controller.signal,
  }));
  assert.equal(response.status, 504);
  assert.equal(signal.aborted, true);
});

test("shared options deduplicate concurrent consumers and reuse the completed list", async () => {
  let reads = 0, release;
  const shared = createSharedOptions(async () => { reads++; return new Promise((resolve) => { release = resolve; }); }, () => "student-a");
  const first = shared.get("all");
  const second = shared.get("all");
  await tick();
  assert.equal(reads, 1);
  release([child]);
  assert.equal((await first)[0].id, 13);
  assert.equal((await second)[0].id, 13);
  assert.equal((await shared.get("all"))[0].id, 13);
  assert.equal(reads, 1);
});

test("Strict Mode's replacement mount joins a request without duplicating the network call", async () => {
  let reads = 0, release, upstream;
  const shared = createSharedOptions(async (_key, signal) => {
    reads++; upstream = signal;
    return new Promise((resolve) => { release = resolve; });
  }, () => "student-a");
  const controller = new AbortController();
  const old = shared.get("all", controller.signal);
  const rejected = assert.rejects(old, /abort/i);
  controller.abort();
  const replacement = shared.get("all");
  await tick(); await rejected;
  assert.equal(reads, 1);
  assert.equal(upstream.aborted, false);
  release([child]);
  await replacement;
});

test("one cancelled consumer does not cancel another, and abandoning all consumers stops upstream work", async () => {
  let upstream, release;
  const shared = createSharedOptions(async (_key, signal) => {
    upstream = signal; return new Promise((resolve) => { release = resolve; });
  }, () => "student-a");
  const a = new AbortController(), b = new AbortController();
  const first = shared.get("all", a.signal), second = shared.get("all", b.signal);
  const rejectedA = assert.rejects(first, /abort/i);
  await tick(); a.abort(); await rejectedA;
  assert.equal(upstream.aborted, false);
  const rejectedB = assert.rejects(second, /abort/i);
  b.abort(); await rejectedB;
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(upstream.aborted, true);
  release([child]); await tick();
});

test("shared options isolate logins, expire, invalidate after mutations and never cache errors", async () => {
  let user = "student-a", reads = 0, fails = false;
  const shared = createSharedOptions(async () => {
    reads++; if (fails) throw new Error("Server error"); return [user];
  }, () => user, 0);
  assert.deepEqual(await shared.get("all"), ["student-a"]);
  assert.deepEqual(await shared.get("all"), ["student-a"]);
  assert.equal(reads, 2);
  user = "teacher-b";
  assert.deepEqual(await shared.get("all"), ["teacher-b"]);
  shared.invalidate(); fails = true;
  await assert.rejects(shared.get("all"), /Server error/);
  fails = false;
  assert.deepEqual(await shared.get("all"), ["teacher-b"]);
  assert.equal(reads, 5);
});

test("shared options reject an old session's late response", async () => {
  let user = "student-a", release;
  const shared = createSharedOptions(async () => new Promise((resolve) => { release = resolve; }), () => user);
  const old = shared.get("all");
  const rejected = assert.rejects(old, /session changed/);
  await tick(); user = "teacher-b"; release([child]); await rejected;
});

test("all client dropdown helpers share results and invalidate them after group changes", async () => {
  const exports = {}, calls = [];
  let user = "student-a";
  vm.runInNewContext(compile("../src/services/test-series.service.ts"), {
    exports, FormData,
    require(name) {
      if (name === "@/constants/api") return { API };
      if (name === "@/lib/shared-options") return { createSharedOptions };
      if (name === "@/utils/auth") return { getAuthSessionIdSnapshot: () => user };
      if (name === "@/lib/test-series") return {};
      if (name === "@/lib/axios") return {
        get: async (path, config) => { calls.push({ path, config }); return { data: { data: [child] } }; },
        post: async () => {}, delete: async () => {},
      };
      throw new Error(name);
    },
  });
  await Promise.all([exports.getTestSubCategories(), exports.getTestSubCategories()]);
  await exports.getTestSubCategories();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, API.TEST_OPTIONS);
  assert.deepEqual(plain(calls[0].config.params), { kind: "sub-categories" });
  await exports.saveTestRecord("sub-categories", { name: "New" });
  await exports.getTestSubCategories();
  assert.equal(calls.length, 2);
  user = "teacher-b";
  await exports.getTestSubCategories();
  assert.equal(calls.length, 3);
  await exports.deleteTestRecord("categories", 3);
  await exports.getTestSubCategories();
  assert.equal(calls.length, 4);
});
