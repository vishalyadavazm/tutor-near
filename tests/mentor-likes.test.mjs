import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as filters from "../src/lib/mentor-directory.ts";

const defaults = {
  searchField: "course",
  searchText: "",
  city: "",
  courses: [],
  experience: "",
  sort: "popular",
};
const profiles = [
  { id: 1, is_liked: false, total_likes: 2 },
  { id: 2, is_liked: true, total_likes: 5 },
];
const compiled = ts.transpileModule(
  readFileSync(
    new URL("../src/components/student/useMentorDirectory.ts", import.meta.url),
    "utf8",
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  },
).outputText;
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
function directory({ toggleLike = async () => {}, records = profiles } = {}) {
  const state = [];
  const effects = new Map();
  const timers = new Set();
  const reads = [];
  const writes = [];
  let cursor = 0;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    AbortController,
    window: {
      setTimeout(fn) {
        timers.add(fn);
        return fn;
      },
      clearTimeout(fn) {
        timers.delete(fn);
      },
    },
    require(name) {
      if (name === "react")
        return {
          useState(initial) {
            const index = cursor++;
            if (!(index in state)) state[index] = initial;
            return [
              state[index],
              (next) => {
                state[index] =
                  typeof next === "function" ? next(state[index]) : next;
              },
            ];
          },
          useRef(initial) {
            const index = cursor++;
            if (!(index in state)) state[index] = { current: initial };
            return state[index];
          },
          useEffect(effect, deps) {
            const index = cursor++;
            if (
              !state[index] ||
              deps.some(
                (value, position) => value !== state[index].deps[position],
              )
            ) {
              const cleanup = state[index]?.cleanup;
              state[index] = { deps, cleanup };
              effects.set(index, effect);
            }
          },
        };
      if (name === "@/lib/mentor-directory") return filters;
      if (name === "@/services/mentor.service")
        return {
          async getDirectoryPage(params) {
            reads.push(params);
            return {
              profiles: records,
              page: params.page,
              perPage: 12,
              totalRecords: 24,
              moreRecords: params.page < 2,
            };
          },
          async toggleLike(...args) {
            writes.push(args);
            return toggleLike(...args);
          },
        };
      throw Error(name);
    },
  });
  const render = () => {
    cursor = 0;
    return exports.default(defaults);
  };
  return {
    render,
    reads,
    writes,
    async settle() {
      for (let count = 0; count < 5; count += 1) {
        render();
        const queued = [...effects];
        effects.clear();
        for (const [index, effect] of queued) {
          state[index].cleanup?.();
          state[index].cleanup = effect();
        }
        const pending = [...timers];
        timers.clear();
        await Promise.all(pending.map((callback) => callback()));
        if (!queued.length && !pending.length) break;
      }
      return render();
    },
  };
}

test("a successful like updates only its tutor after acknowledgement, without a list request or loading state", async () => {
  const reply = deferred();
  const view = directory({ toggleLike: () => reply.promise });
  await view.settle();
  view.render().setPage(2);
  const before = await view.settle();
  const pending = before.toggleLike(1, false);
  assert.equal(view.render().loading, false);
  assert.equal(view.render().profiles[0].is_liked, false);
  assert.deepEqual([...view.render().likingIds], [1]);
  reply.resolve();
  assert.equal(await pending, true);
  const after = await view.settle();
  assert.equal(after.profiles[0].is_liked, true);
  assert.equal(after.profiles[0].total_likes, 3);
  assert.equal(after.profiles[1], before.profiles[1]);
  assert.equal(after.page, 2);
  assert.equal(after.totalRecords, 24);
  assert.equal(after.loading, false);
  assert.equal(view.reads.length, 2);
  assert.deepEqual(view.writes, [[1, false]]);
  assert.deepEqual([...after.likingIds], []);
});

test("a failed like preserves the heart and count and remains retryable", async () => {
  let fail = true;
  const view = directory({
    toggleLike: async () => {
      if (fail) throw Error("Network failed");
    },
  });
  await view.settle();
  assert.equal(await view.render().toggleLike(1, false), false);
  assert.equal(view.render().profiles[0], profiles[0]);
  assert.match(view.render().likeError, /Couldn't update like/);
  assert.equal(view.render().loading, false);
  fail = false;
  assert.equal(await view.render().toggleLike(1, false), true);
  assert.equal(view.render().profiles[0].is_liked, true);
  assert.equal(view.render().likeError, null);
  assert.equal(view.reads.length, 1);
});

test("unlike updates just that tutor and never produces a negative like count", async () => {
  const view = directory({
    records: [{ ...profiles[0], is_liked: true, total_likes: 0 }, profiles[1]],
  });
  await view.settle();
  await view.render().toggleLike(1, true);
  assert.equal(view.render().profiles[0].is_liked, false);
  assert.equal(view.render().profiles[0].total_likes, 0);
  assert.equal(view.render().profiles[1], profiles[1]);
  assert.equal(view.reads.length, 1);
});

test("duplicate clicks are blocked per tutor while different tutors can save independently", async () => {
  const first = deferred();
  const second = deferred();
  const view = directory({
    toggleLike: (id) => (id === 1 ? first.promise : second.promise),
  });
  await view.settle();
  const firstSave = view.render().toggleLike(1, false);
  const secondSave = view.render().toggleLike(2, true);
  assert.equal(await view.render().toggleLike(1, false), false);
  assert.equal(view.writes.length, 2);
  assert.deepEqual([...view.render().likingIds], [1, 2]);
  second.resolve();
  await secondSave;
  assert.deepEqual([...view.render().likingIds], [1]);
  first.resolve();
  await firstSave;
  assert.equal(view.render().profiles[0].total_likes, 3);
  assert.equal(view.render().profiles[1].total_likes, 4);
  assert.equal(view.reads.length, 1);
  assert.equal(view.render().loading, false);
});
