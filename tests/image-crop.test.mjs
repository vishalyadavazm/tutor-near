import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { imageCropRect, validateCropSource, exportCroppedImage, PROFILE_IMAGE_SETTINGS } from "../src/lib/image-crop.ts";
import { API } from "../src/constants/api.ts";

test("landscape photos crop to a centered square without stretching", () => {
  assert.deepEqual(imageCropRect(1600, 900, 1, 1, 0, 0), { x: 350, y: 0, width: 900, height: 900 });
});

test("portrait photos crop to a centered square without blank edges", () => {
  assert.deepEqual(imageCropRect(900, 1600, 1, 1, 0, 0), { x: 0, y: 350, width: 900, height: 900 });
});

test("banner crops use the four-to-one output ratio", () => {
  assert.deepEqual(imageCropRect(1600, 900, 4, 1, 0, 0), { x: 0, y: 250, width: 1600, height: 400 });
  assert.equal(PROFILE_IMAGE_SETTINGS.banner.width / PROFILE_IMAGE_SETTINGS.banner.height, 4);
});

test("zoom crops a smaller source region while keeping its center", () => {
  assert.deepEqual(imageCropRect(1600, 900, 1, 2, 0, 0), { x: 575, y: 225, width: 450, height: 450 });
});

test("pan and zoom always keep the source rectangle inside the original image", () => {
  for (const [width, height] of [[1600, 900], [900, 1600], [512, 512]]) {
    for (const aspect of [1, 4]) for (const zoom of [0.5, 1, 2, 3]) {
      for (const x of [-5, -1, 0, 1, 5]) for (const y of [-5, -1, 0, 1, 5]) {
        const rect = imageCropRect(width, height, aspect, zoom, x, y);
        assert.ok(rect.x >= 0 && rect.y >= 0);
        assert.ok(rect.x + rect.width <= width + 0.00001);
        assert.ok(rect.y + rect.height <= height + 0.00001);
        assert.ok(Math.abs(rect.width / rect.height - aspect) < 0.00001);
      }
    }
  }
});

test("dragging toward the right reveals the original image's left side", () => {
  assert.equal(imageCropRect(1600, 900, 1, 1, 1, 0).x, 0);
  assert.equal(imageCropRect(1600, 900, 1, 1, -1, 0).x, 700);
});

test("unsupported and oversized sources are rejected before opening the cropper", () => {
  assert.match(validateCropSource({ type: "image/svg+xml", size: 100 }), /JPG, PNG, or WebP/);
  assert.match(validateCropSource({ type: "image/png", size: 21 * 1024 * 1024 }), /20 MB/);
  assert.equal(validateCropSource({ type: "image/jpeg", size: 5 * 1024 * 1024 }), null);
});

test("photo export compresses the crop into a JPEG below the backend limit", async () => {
  const calls = [];
  const canvas = { toBlob(callback, type, quality) {
    calls.push({ type, quality });
    callback(new Blob([new Uint8Array(calls.length === 1 ? 1100000 : 500000)], { type }));
  } };
  const file = await exportCroppedImage(canvas, "photo");
  assert.equal(file.type, "image/jpeg");
  assert.match(file.name, /^photo-\d+\.jpg$/);
  assert.ok(file.size <= 1024 * 1024);
  assert.deepEqual(calls, [{ type: "image/jpeg", quality: 0.92 }, { type: "image/jpeg", quality: 0.8 }]);
});

test("banner export allows up to two MB", async () => {
  const canvas = { toBlob(callback, type) { callback(new Blob([new Uint8Array(1500000)], { type })); } };
  const file = await exportCroppedImage(canvas, "banner");
  assert.equal(file.size, 1500000);
  assert.match(file.name, /^banner-/);
});

test("failed or still oversized canvas exports never produce an upload file", async () => {
  await assert.rejects(exportCroppedImage({ toBlob(callback) { callback(null); } }, "photo"), /Unable to prepare/);
  await assert.rejects(exportCroppedImage({ toBlob(callback, type) { callback(new Blob([new Uint8Array(2100000)], { type })); } }, "photo"), /too large/);
});

test("student profile create and update send cropped photo and banner files", async () => {
  const compiled = ts.transpileModule(readFileSync(new URL("../src/services/student.service.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const exports = {};
  const calls = [];
  const capture = async (path, body) => {
    calls.push({ path, photo: body.get("profile_pic"), banner: body.get("banner") });
    return { data: {} };
  };
  vm.runInNewContext(compiled, {
    exports, FormData,
    require(name) {
      if (name === "@/lib/axios") return { post: capture, patch: capture };
      if (name === "@/constants/api") return { API };
      if (name === "axios") return { isAxiosError: () => false };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  });
  const photo = new File(["photo crop"], "photo.jpg", { type: "image/jpeg" });
  const banner = new File(["banner crop"], "banner.jpg", { type: "image/jpeg" });
  const payload = { profile_pic: photo, banner, gender: "Male", about: "Student", temp_address: "Delhi", permanent_address: "Delhi", city: "Delhi", state: "Delhi", country: "India", standard: 1 };
  await exports.default.createProfile(payload);
  await exports.default.updateProfile(10, payload);
  assert.deepEqual(calls.map((call) => call.path), ["/student/profile", "/student/profile/10"]);
  for (const call of calls) {
    assert.equal(await call.photo.text(), "photo crop");
    assert.equal(await call.banner.text(), "banner crop");
    assert.equal(call.banner.type, "image/jpeg");
  }
});
