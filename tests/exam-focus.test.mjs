import assert from "node:assert/strict";
import test from "node:test";
import {
  createExamFocusMonitor,
  requestExamFullscreen,
} from "../src/lib/exam-focus.ts";
import { examBrowser } from "./helpers/exam-browser.mjs";

test("fullscreen preflight requires browser support, successful entry and permission", async () => {
  const env = examBrowser({ fullscreen: false });
  env.document.fullscreenEnabled = false;
  await assert.rejects(
    requestExamFullscreen(env.document),
    /cannot run full-screen/,
  );
  assert.equal(env.requests, 0);
  env.document.fullscreenEnabled = true;
  const request = env.document.documentElement.requestFullscreen;
  env.document.documentElement.requestFullscreen = async () => {
    throw new Error("denied");
  };
  await assert.rejects(requestExamFullscreen(env.document), /blocked/);
  env.document.documentElement.requestFullscreen = async () => {};
  await assert.rejects(requestExamFullscreen(env.document), /not enabled/);
  env.document.documentElement.requestFullscreen = request;
  await requestExamFullscreen(env.document);
  await requestExamFullscreen(env.document);
  assert.equal(env.requests, 1);
});

test("focus loss locks once per interruption and requires explicit return even after focus is restored", async () => {
  const env = examBrowser({ fullscreen: false });
  const monitor = createExamFocusMonitor("user:8:attempt:340", env);
  monitor.mount({ active: true });
  assert.equal(monitor.canInteract(), false);
  await monitor.enter();
  assert.equal(monitor.canInteract(), true);
  env.focus(false);
  env.visible(false);
  await env.document.exitFullscreen();
  assert.equal(monitor.canInteract(), false);
  assert.equal(monitor.getSnapshot().interruptions, 1);
  env.visible(true);
  env.focus(true);
  await requestExamFullscreen(env.document);
  assert.equal(monitor.canInteract(), false);
  await monitor.enter();
  assert.equal(monitor.canInteract(), true);
  env.focus(false);
  assert.equal(monitor.getSnapshot().interruptions, 2);
  assert.deepEqual(JSON.parse(env.storage.get("user:8:attempt:340")), {
    interruptions: 2,
  });
  assert.equal(
    createExamFocusMonitor("user:8:attempt:340", env).getSnapshot()
      .interruptions,
    2,
  );
  assert.equal(
    createExamFocusMonitor("user:9:attempt:340", env).getSnapshot()
      .interruptions,
    0,
  );
});

test("Strict Mode reattachment keeps transferred fullscreen; leaving and finishing release it", async () => {
  const env = examBrowser();
  const monitor = createExamFocusMonitor(undefined, env);
  monitor.mount({ active: false });
  monitor.unmount();
  monitor.mount({ active: false });
  await Promise.resolve();
  assert.equal(env.exits, 0);
  monitor.mount({ active: true });
  assert.equal(monitor.canInteract(), true);
  monitor.unmount();
  monitor.mount({ active: true });
  await Promise.resolve();
  assert.equal(env.exits, 0);
  monitor.mount({ active: false, release: true });
  assert.equal(env.exits, 1);
  await requestExamFullscreen(env.document);
  monitor.mount({ active: true });
  monitor.unmount();
  await Promise.resolve();
  assert.equal(env.exits, 2);
});

test("an asynchronous fullscreen request cannot reopen an unmounted test", async () => {
  const env = examBrowser({ fullscreen: false });
  let release;
  const request = env.document.documentElement.requestFullscreen;
  env.document.documentElement.requestFullscreen = () =>
    new Promise((resolve) => {
      release = async () => {
        await request();
        resolve();
      };
    });
  const monitor = createExamFocusMonitor(undefined, env);
  monitor.mount({ active: true });
  const entering = monitor.enter();
  monitor.unmount();
  await release();
  await entering;
  assert.equal(monitor.canInteract(), false);
  assert.equal(env.document.fullscreenElement, null);
});

test("storage denial does not prevent locking; unchanged events keep snapshots stable", async () => {
  const env = examBrowser();
  env.window.localStorage.getItem = () => {
    throw new Error("blocked");
  };
  env.window.localStorage.setItem = () => {
    throw new Error("blocked");
  };
  const monitor = createExamFocusMonitor("attempt", env);
  let updates = 0;
  const unsubscribe = monitor.subscribe(() => {
    updates += 1;
  });
  monitor.mount({ active: true });
  const snapshot = monitor.getSnapshot();
  env.focus(true);
  assert.equal(monitor.getSnapshot(), snapshot);
  assert.equal(updates, 1);
  env.focus(false);
  assert.equal(monitor.canInteract(), false);
  assert.equal(monitor.getSnapshot().interruptions, 1);
  unsubscribe();
  monitor.unmount();
  const count = updates;
  env.focus(true);
  assert.equal(updates, count);
});
