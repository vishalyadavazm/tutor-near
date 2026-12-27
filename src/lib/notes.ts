import type {
  MyPermissions,
  PermissionAction,
  TestCreatorRef,
  TestRef,
} from "./test-series";

export type NoteKind = "categories" | "sub-categories" | "notes";
export interface NoteCategory {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
  order: number;
  sub_category_count: number;
  created_by?: TestCreatorRef | null;
}
export interface NoteSubCategory extends Omit<
  NoteCategory,
  "sub_category_count"
> {
  category: TestRef;
  note_count: number;
}
export interface StudyNote {
  id: number;
  category: TestRef;
  sub_category: TestRef;
  title: string;
  description: string;
  file_name: string;
  file_size: number;
  file_type: string;
  view_url: string;
  download_url: string;
  can_download: boolean;
  is_published: boolean;
  allow_download: boolean;
  is_active: boolean;
  is_free: boolean;
  created_by?: TestCreatorRef | null;
  created_t?: string;
}
export interface NoteSettings {
  allowed_extensions: string[];
  max_file_size_mb: number;
}
export interface NoteRecords {
  categories: NoteCategory;
  "sub-categories": NoteSubCategory;
  notes: StudyNote;
}
export function noteTeacher(account: MyPermissions | null): boolean {
  return account?.profile_type?.trim().toLowerCase() === "teacher";
}
export function ownsNote(
  account: MyPermissions | null,
  record: { created_by?: TestCreatorRef | null },
): boolean {
  return (
    Number.isSafeInteger(account?.id) &&
    (account?.id ?? 0) > 0 &&
    record.created_by?.id === account?.id
  );
}
export function canManageNote(
  account: MyPermissions | null,
  kind: NoteKind,
  action: PermissionAction,
  record?: { created_by?: TestCreatorRef | null },
): boolean {
  if (kind === "categories") return !!account?.is_admin;
  return (
    !!account &&
    (account.is_admin || account.permissions.notes?.[action] === true) &&
    (!!account.is_admin ||
      (noteTeacher(account) &&
        (action === "create" || (!!record && ownsNote(account, record)))))
  );
}
const blockedExtensions = new Set([
  "html",
  "htm",
  "xhtml",
  "svg",
  "svgz",
  "js",
  "mjs",
  "cjs",
  "jsx",
  "tsx",
  "php",
  "exe",
  "bat",
  "cmd",
  "ps1",
  "sh",
  "xml",
  "wasm",
]);
export function validateNoteSettings(value: NoteSettings): string | null {
  if (
    !Number.isInteger(value.max_file_size_mb) ||
    value.max_file_size_mb < 1 ||
    value.max_file_size_mb > 100
  )
    return "File size must be from 1 to 100 MB.";
  if (
    !Array.isArray(value.allowed_extensions) ||
    !value.allowed_extensions.length ||
    value.allowed_extensions.some(
      (extension) =>
        !/^[a-z0-9]+$/.test(extension) || blockedExtensions.has(extension),
    )
  )
    return "Choose safe file extensions such as pdf or docx. Scriptable and executable formats are not allowed.";
  return null;
}
export function noteExtension(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}
export function validateNoteFile(
  file: Pick<File, "name" | "size">,
  settings: NoteSettings,
): string | null {
  const extension = noteExtension(file.name);
  if (validateNoteSettings(settings))
    return "Unable to confirm the upload settings. Refresh and try again.";
  if (
    blockedExtensions.has(extension) ||
    !settings.allowed_extensions.includes(extension)
  )
    return `Choose a file in one of these formats: ${settings.allowed_extensions.join(", ")}.`;
  if (!file.size || file.size > settings.max_file_size_mb * 1024 * 1024)
    return `Choose a non-empty file no larger than ${settings.max_file_size_mb} MB.`;
  return null;
}
export function noteSearch(field: string, value: string): string {
  const text = value.trim();
  if (/[:,]/.test(text)) throw new Error("Search without commas or colons.");
  return text ? `${field}:contains:${text}` : "";
}
export function noteSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
