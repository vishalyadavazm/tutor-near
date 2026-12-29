import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as notes from "../src/lib/notes.ts";
import { permitted } from "../src/lib/test-series.ts";
import { getApiErrorMessage } from "../src/lib/api-error.ts";
import { API } from "../src/constants/api.ts";

const teacher = {
  id: 7, profile_type: "Teacher", is_admin: false,
  permissions: {
    notes: { read: true, create: true, update: true, delete: true },
    note_category: { read: true, create: true, update: true, delete: true },
  },
};
const admin = { id: 1, profile_type: "Admin", is_admin: true, permissions: {} };
const category = { id: 3, name: "SSC", is_active: true };
const group = { id: 13, name: "Polity", category, is_active: true, created_by: { id: 90 } };
const settings = { allowed_extensions: ["pdf"], max_file_size_mb: 20 };
const note = {
  id: 5, category, sub_category: group, title: "Fundamental Rights", description: "Study notes",
  file_name: "polity.pdf", file_size: 100, file_type: "pdf", can_download: false,
  is_published: true, allow_download: false, is_active: true, is_free: true,
  created_by: { id: 7, first_name: "Amit", profile_type: "Teacher" },
  view_url: "https://untrusted.example/private.pdf", download_url: "https://untrusted.example/download",
};
const plain = (value) => JSON.parse(JSON.stringify(value));
function compile(path) {
  return ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
      esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
}
function service(api) {
  const exports = {};
  vm.runInNewContext(compile("../src/services/notes.service.ts"), {
    exports, Blob, FormData, File,
    require(name) {
      if (name === "@/lib/axios") return api;
      if (name === "@/constants/api") return { API };
      if (name === "@/lib/notes") return notes;
      if (name === "@/lib/api-error") return { getApiErrorMessage };
      throw new Error(name);
    },
  });
  return exports;
}
function find(tree, predicate) {
  if (!tree || typeof tree !== "object") return null;
  if (Array.isArray(tree)) return tree.map((item) => find(item, predicate)).find(Boolean) ?? null;
  return predicate(tree) ? tree : find(tree.props?.children, predicate);
}
function harness(file, { account = teacher, props = {}, services = {}, list } = {}) {
  const state = [], effects = [];
  let cursor = 0, current = account;
  const react = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
      return [state[index], (next) => { state[index] = typeof next === "function" ? next(state[index]) : next; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = { current: initial };
      return state[index];
    },
    useEffect(effect, deps) {
      const index = cursor++, previous = state[index];
      if (!previous || deps.some((value, at) => value !== previous.deps?.[at])) {
        state[index] = { deps, cleanup: previous?.cleanup };
        effects.push(() => { state[index].cleanup?.(); state[index].cleanup = effect(); });
      }
    },
  };
  const exports = {};
  vm.runInNewContext(compile(`../src/components/notes/${file}.${file === "useNotesList" ? "ts" : "tsx"}`), {
    exports, AbortController, FormData, File, Blob, URL, Error,
    require(name) {
      if (name === "react") return react;
      if (name === "react/jsx-runtime") return jsxRuntime;
      if (name === "@/lib/notes") return notes;
      if (name === "@/services/notes.service") return {
        getNoteChoices: async (kind) => kind === "categories" ? [category] : [group],
        getNoteSettings: async () => settings,
        ...services,
      };
      if (name === "@/components/test-series/PermissionsProvider") return {
        ModuleGate: "module-gate",
        usePermissions: () => ({ account: current, can: (module, action) => permitted(current, module, action) }),
      };
      if (name === "@/components/test-series/TestUI") return {
        ErrorNote: "error-note", TestModal: "test-modal", ConfirmDelete: "confirm-delete",
        Pagination: "pagination", Flag: "flag", errorText: (error) => error.message,
        card: "card", input: "input", primary: "primary", secondary: "secondary",
      };
      if (name === "./useNotesList") return list;
      if (name === "./NoteReader") return "note-reader";
      if (name === "./PdfReader") return "pdf-reader";
      if (name === "./ReferenceForm") return "reference-form";
      if (name === "./NoteForm") return "note-form";
      if (name === "@/components/ui/Select") return "select";
      if (name === "@/components/test-series/TestCreator") return "test-creator";
      if (name === "@/lib/notifications") return { notifySuccess() {} };
      if (name === "next/link") return "a";
      if (name === "react-icons/fi") return { FiFileText: "file-icon" };
      throw new Error(name);
    },
  });
  return {
    tree() {
      cursor = 0;
      if (file === "useNotesList") return exports.default("notes", props);
      const tree = exports.default(props);
      return tree?.type === "module-gate" ? tree.props.children.type(tree.props.children.props) : tree;
    },
    async flush() { effects.splice(0).forEach((effect) => effect()); await new Promise((resolve) => setImmediate(resolve)); },
    account(next) { current = next; },
    unmount() { for (const item of state) item?.cleanup?.(); },
  };
}
const button = (tree, label) => find(tree, (n) => n.type === "button" && n.props.children === label);
const submit = (view) => find(view.tree(), (n) => n.type === "form").props.onSubmit({ preventDefault() {} });
const errors = (tree) => find(tree, (n) => n.type === "error-note" && n.props.message)?.props.message ?? "";

test("Notes mutations enforce hard roles and teacher ownership even with broad matrix grants", () => {
  for (const role of ["Student", "Parent", "Staff"]) {
    const account = { ...teacher, profile_type: role };
    for (const kind of ["categories", "sub-categories", "notes"])
      for (const action of ["create", "update", "delete"])
        assert.equal(notes.canManageNote(account, kind, action, note), false);
  }
  assert.equal(notes.canManageNote(teacher, "categories", "create"), false);
  assert.equal(notes.canManageNote(teacher, "sub-categories", "create"), true);
  assert.equal(notes.canManageNote(teacher, "notes", "update", note), true);
  assert.equal(notes.canManageNote(teacher, "notes", "delete", { created_by: { id: 90 } }), false);
  assert.equal(notes.canManageNote({ ...teacher, id: undefined }, "notes", "delete", {}), false);
  assert.equal(notes.canManageNote({ ...teacher, permissions: {} }, "notes", "update", note), false);
  assert.equal(notes.canManageNote(admin, "notes", "delete", note), true);
  assert.equal(notes.canManageNote(admin, "categories", "create"), true);
});

test("Notes file validation respects server settings, case, size and forbidden formats", () => {
  assert.equal(notes.validateNoteFile({ name: "POLITY.PDF", size: 20 * 1024 ** 2 }, settings), null);
  for (const file of [{ name: "x.pdf", size: 0 }, { name: "x.pdf", size: 20 * 1024 ** 2 + 1 },
    { name: "x.docx", size: 2 }, { name: "x.pdf.exe", size: 2 }])
    assert.ok(notes.validateNoteFile(file, settings));
  for (const extension of ["svg", "html", "js", "ps1"])
    assert.ok(notes.validateNoteSettings({ ...settings, allowed_extensions: [extension] }));
  for (const size of [0, 101, 1.5, NaN])
    assert.ok(notes.validateNoteSettings({ ...settings, max_file_size_mb: size }));
  assert.throws(() => notes.noteSearch("title", "x,is_published:eq:false"));
  assert.equal(notes.noteSearch("title", "  Polity  "), "title:contains:Polity");
});

test("Notes lists use ten entries and fetch all active group choices without restricting creators", async () => {
  const calls = [], signal = new AbortController().signal;
  const api = service({ get: async (path, config) => {
    calls.push({ path, config });
    const page = config.params.page;
    return { data: { data: page === 1 ? [group] : [{ ...group, id: 14 }, { ...group, id: 15, is_active: false }],
      info: { more_records: page === 1, total_records: 3 } } };
  } });
  await api.getNotePage("notes");
  assert.equal(calls[0].config.params.per_page, 10);
  calls.length = 0;
  const choices = await api.getNoteChoices("sub-categories", signal);
  assert.deepEqual(Array.from(choices, (item) => item.id), [13, 14]);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].path, API.NOTE_SUB_CATEGORIES);
  assert.equal(calls[1].config.params.page, 2);
  assert.equal(calls[1].config.params.per_page, 100);
  assert.equal(calls[1].config.params.filter, "is_active:eq:true");
  assert.equal(calls[1].config.signal, signal);
});

test("Multipart note writes preserve false flags and let Axios generate the boundary", async () => {
  const calls = [];
  const api = service({ patch: async (...args) => calls.push(args), post: async (...args) => calls.push(args) });
  const body = new FormData();
  body.append("allow_download", "false"); body.append("is_published", "false");
  body.append("file", new File(["%PDF-1.7"], "a.pdf"));
  await api.saveNoteRecord("notes", body);
  assert.equal(calls[0][0], API.NOTES);
  assert.equal(calls[0][1].get("allow_download"), "false");
  assert.equal(calls[0][2].headers["Content-Type"], undefined);
  assert.equal(calls[0][2].timeout, 120000);
  await api.saveNoteRecord("sub-categories", { name: "New" }, 13);
  assert.equal(calls[1][0], `${API.NOTE_SUB_CATEGORIES}/13`);
  await assert.rejects(api.saveNoteRecord("notes", {}, -1), /Invalid/);
});

test("Notes choices stop at the total and reject pages that make no progress", async () => {
  for (const total of [1, undefined]) {
    let reads = 0;
    const api = service({ get: async (_path, config) => {
      reads++;
      return { data: { data: [group], info: { page: config.params.page, more_records: true, total_records: total } } };
    } });
    if (total === 1) assert.equal((await api.getNoteChoices("sub-categories")).length, 1);
    else await assert.rejects(api.getNoteChoices("sub-categories"), /repeated a page/);
    assert.equal(reads, total === 1 ? 1 : 2);
  }
});

test("Download rechecks current permission and never follows metadata URLs", async () => {
  const calls = [];
  let allowed = false;
  const file = new Blob(["%PDF-1.7"]);
  const api = service({ get: async (path, config) => {
    calls.push({ path, config });
    return { data: path.endsWith("/download") ? file : { data: { ...note, can_download: allowed } } };
  } });
  await assert.rejects(api.downloadNote(5), /Download is not allowed/);
  assert.equal(calls.length, 1);
  allowed = true;
  const signal = new AbortController().signal;
  assert.equal((await api.downloadNote(5, signal)).file, file);
  assert.deepEqual(calls.map((item) => item.path), [`${API.NOTES}/5`, `${API.NOTES}/5`, `${API.NOTES}/5/download`]);
  assert.equal(calls[2].config.responseType, "blob");
  assert.equal(calls[2].config.signal, signal);
  allowed = false;
  await assert.rejects(api.downloadNote(5), /Download is not allowed/);
  assert.equal(calls.length, 4);
});

test("File errors decode authenticated blob JSON and settings reject unsafe writes", async () => {
  let writes = 0;
  const api = service({
    get: async () => { throw { response: { data: new Blob([JSON.stringify({ detail: "Only view access is allowed." })]) } }; },
    patch: async () => { writes++; },
  });
  await assert.rejects(api.getNoteFile(5, "download"), /Only view access is allowed/);
  await assert.rejects(api.saveNoteSettings({ ...settings, allowed_extensions: ["svg"] }), /not allowed/);
  assert.equal(writes, 0);
});

test("Invalid note details and protected group deletion errors fail visibly", async () => {
  const api = service({
    get: async () => ({ data: { data: { ...note, id: 6 } } }),
    delete: async () => { throw new Error("Sub category has notes. Delete or move them first."); },
  });
  await assert.rejects(api.getNote(5), /Unexpected note response/);
  await assert.rejects(api.deleteNoteRecord("sub-categories", 13), /Delete or move them first/);
});

async function uploadForm(services = {}, account = teacher, record) {
  const view = harness("NoteForm", { account, services, props: { record, onClose() {}, onSaved() {} } });
  view.tree(); await view.flush();
  if (!record) {
    find(view.tree(), (n) => n.type === "input" && n.props.placeholder?.startsWith("e.g.")).props.onChange({ target: { value: "  Polity notes  " } });
    find(view.tree(), (n) => n.props?.["aria-label"] === "Note category").props.onValueChange("3");
    find(view.tree(), (n) => n.props?.["aria-label"] === "Note subcategory").props.onValueChange("13");
    find(view.tree(), (n) => n.type === "input" && n.props.type === "file").props.onChange({ target: { files: [new File(["%PDF-1.7"], "polity.pdf")] } });
  }
  return view;
}

test("Teacher uploads into another creator's active group and defaults to draft/view-only", async () => {
  const calls = [];
  const view = await uploadForm({ saveNoteRecord: async (...args) => calls.push(args) });
  await submit(view);
  assert.equal(calls.length, 1);
  const body = calls[0][1];
  assert.equal(body.get("sub_category"), "13");
  assert.equal(body.get("title"), "Polity notes");
  assert.equal(body.get("is_published"), "false");
  assert.equal(body.get("allow_download"), "false");
  assert.equal(body.has("is_active"), false);
});

test("Note submit blocks students, revoked grants and inactive destinations", async () => {
  let writes = 0;
  const services = { saveNoteRecord: async () => { writes++; } };
  const view = await uploadForm(services);
  view.account({ ...teacher, profile_type: "Student" });
  await submit(view);
  assert.equal(writes, 0);
  const blocked = await uploadForm({ ...services, getNoteChoices: async (kind) => kind === "categories" ? [category] : [] });
  await submit(blocked);
  assert.equal(writes, 0);
  assert.match(errors(blocked.tree()), /active subcategory/);
});

test("Note metadata edit keeps unchanged inactive hierarchy and omits teacher active flag", async () => {
  const calls = [];
  const view = await uploadForm({
    getNoteChoices: async () => [], saveNoteRecord: async (...args) => calls.push(args),
  }, teacher, note);
  await submit(view);
  assert.equal(calls[0][2], 5);
  assert.deepEqual(plain(calls[0][1]), { title: note.title, description: note.description, is_published: true, allow_download: false });
});

test("Note writes stay locked during upload and retain errors for retry", async () => {
  let writes = 0, reject;
  const view = await uploadForm({ saveNoteRecord: () => { writes++; return new Promise((_, fail) => { reject = fail; }); } });
  const pending = submit(view);
  await submit(view);
  assert.equal(writes, 1);
  reject(new Error("File content does not match its type.")); await pending;
  assert.match(errors(view.tree()), /File content does not match/);
  assert.ok(find(view.tree(), (n) => n.type === "form"));
});

test("Category management is Admin-only and teacher groups omit is_active", async () => {
  const calls = [];
  const props = { kind: "categories", onClose() {}, onSaved() {} };
  const forbidden = harness("ReferenceForm", { props, services: { saveNoteRecord: async (...args) => calls.push(args) } });
  await submit(forbidden);
  assert.equal(calls.length, 0);
  const view = harness("ReferenceForm", { props: { ...props, kind: "sub-categories" }, services: { saveNoteRecord: async (...args) => calls.push(args) } });
  view.tree(); await view.flush();
  find(view.tree(), (n) => n.type === "input" && n.props.maxLength === 100).props.onChange({ target: { value: "Pre Exam Notes" } });
  find(view.tree(), (n) => n.props?.["aria-label"] === "Notes parent category").props.onValueChange("3");
  await submit(view);
  assert.deepEqual(plain(calls[0][1]), { name: "Pre Exam Notes", description: "", order: 0, category: 3 });
});

test("Teacher profile Notes is creator-filtered and excludes drafts and other teachers", () => {
  let query;
  const view = harness("NotesCatalog", { props: { creatorId: 7, creatorName: "Amit" }, list: (kind, value) => {
    assert.equal(kind, "notes"); query = value;
    return { data: [note, { ...note, id: 6, is_published: false }, { ...note, id: 7, created_by: { id: 90 } }], info: { total_records: 1 }, loading: false, refresh() {} };
  } });
  const tree = view.tree();
  assert.equal(query.filter, "created_by:eq:7,is_published:eq:true,is_active:eq:true");
  assert.equal(find(tree, (n) => n.type === "pagination").props.count, 1);
  assert.equal(button(tree, "Upload note"), null);
});

test("My Notes never falls back to an unfiltered request without an account ID", () => {
  let enabled;
  harness("NotesCatalog", { account: { ...teacher, id: undefined }, props: { mineOnly: true }, list: (_kind, _query, active) => {
    enabled = active; return { data: [], info: {}, loading: false, refresh() {} };
  } }).tree();
  assert.equal(enabled, false);
});

test("Notes search retains hierarchy filters and pagination requests only the chosen page", async () => {
  let query;
  const view = harness("NotesCatalog", {
    props: { initialCategory: "3", initialSubCategory: "13" },
    list: (_kind, value) => {
      query = value; return { data: [], info: { total_records: 25 }, loading: false, refresh() {} };
    },
  });
  find(view.tree(), (n) => n.type === "pagination").props.onPage(3);
  view.tree(); assert.equal(query.page, 3);
  find(view.tree(), (n) => n.props?.["aria-label"] === "Search notes").props.onChange({ target: { value: "rights" } });
  await submit(view); view.tree();
  assert.equal(query.page, 1);
  assert.equal(query.filter, "title:contains:rights,category:eq:3,sub_category:eq:13");
});

test("Notes list cancels prior requests and never restores data from a previous account", async () => {
  const pending = [];
  const view = harness("useNotesList", { props: { page: 1 }, services: { getNotePage: (...args) => new Promise((resolve) => pending.push({ args, resolve })) } });
  assert.deepEqual(Array.from(view.tree().data), []); await view.flush();
  pending[0].resolve({ data: [note], info: { total_records: 1 } });
  await view.flush();
  assert.equal(view.tree().data.length, 1);
  view.account({ ...teacher, id: 8 });
  assert.equal(view.tree().data.length, 0); await view.flush();
  assert.equal(pending[0].args[2].aborted, true);
  pending[1].resolve({ data: [], info: { total_records: 0 } }); await view.flush();
  assert.equal(view.tree().info.total_records, 0);
});

test("View-only detail has a reader but no Download action; backend flag controls owner access", async () => {
  for (const can_download of [false, true]) {
    const view = harness("NoteDetail", { props: { id: 5 }, services: { getNote: async () => ({ ...note, can_download }) } });
    view.tree(); await view.flush();
    const tree = view.tree();
    assert.equal(!!button(tree, "Download"), can_download);
    assert.ok(find(tree, (n) => n.type === "note-reader"));
    assert.equal(find(tree, (n) => n.type === "test-creator").props.profileTab, "notes");
  }
});

test("PDF reader loads the authenticated view endpoint and aborts on leaving", async () => {
  let request;
  const view = harness("NoteReader", { props: { note }, services: { getNoteFile: async (...args) => { request = args; return new Blob(["%PDF-1.7"]); } } });
  view.tree(); await view.flush();
  assert.equal(request[0], 5); assert.equal(request[1], "view");
  assert.ok(find(view.tree(), (n) => n.type === "pdf-reader"));
  view.unmount(); assert.equal(request[2].aborted, true);
});

test("Unsupported view-only formats do not fetch files or introduce an external viewer", async () => {
  let reads = 0;
  const view = harness("NoteReader", { props: { note: { ...note, file_name: "notes.docx" } }, services: { getNoteFile: async () => { reads++; } } });
  const tree = view.tree(); await view.flush();
  assert.equal(reads, 0);
  assert.equal(find(tree, (n) => n.type === "iframe" || n.type === "a"), null);
  assert.match(JSON.stringify(tree), /PDF version/);
});

test("Notes settings recheck Admin identity immediately before saving", async () => {
  let writes = 0;
  const view = harness("NotesSettings", { account: admin, services: { saveNoteSettings: async () => { writes++; } } });
  view.tree(); await view.flush();
  view.account(teacher);
  await submit(view);
  assert.equal(writes, 0);
});

test("Notes navigation requires read access and My Notes requires an uploading role", () => {
  assert.equal(harness("NotesLink", { account: { ...teacher, permissions: {} } }).tree(), null);
  assert.equal(harness("NotesLink", { account: { ...teacher, profile_type: "Student" }, props: { mine: true } }).tree(), null);
  assert.equal(harness("NotesLink", { account: teacher, props: { mine: true } }).tree().props.href, "/notes/mine");
  assert.equal(harness("NotesLink", { account: { ...teacher, profile_type: "Student" } }).tree().props.href, "/notes");
});
