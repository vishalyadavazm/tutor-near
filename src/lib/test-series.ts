export type TestModule =
  | "test_category"
  | "test_sub_category"
  | "test_series"
  | "test_attempt"
  | "note_category"
  | "notes";
export type PermissionAction = "create" | "read" | "update" | "delete";
export type PermissionRole = "Teacher" | "Student" | "Parent" | "Staff";
export interface PermissionFlags {
  create: boolean;
  read: boolean;
  update: boolean;
  delete: boolean;
}
export interface MyPermissions {
  id?: number;
  profile_type: string;
  is_admin: boolean;
  permissions: Record<string, PermissionFlags>;
}
export interface TestRef {
  id: number;
  name: string;
}
export interface TestCreatorRef {
  id: number;
  email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  profile_type?: string | null;
  /** Older API responses used name for the creator's email. Ownership only. */
  name?: string;
}
export interface TestCategory {
  id: number;
  name: string;
  description: string;
  is_active: boolean;
}
export interface TestSubCategory {
  id: number;
  category: TestRef;
  name: string;
  description: string;
  order: number;
  is_active: boolean;
  test_count: number;
  created_by?: TestCreatorRef | null;
}
export interface TestSeries {
  id: number;
  category: TestRef;
  sub_category?: TestRef | null;
  name: string;
  description: string;
  duration_minutes: number | null;
  is_published: boolean;
  is_active: boolean;
  question_count: number;
  rating_sum?: number;
  rating_count?: number;
  average_rating?: number;
  total_likes?: number;
  is_liked?: boolean;
  my_rating?: number | null;
  is_saved?: boolean;
  is_attempted?: boolean;
  my_attempt_count?: number;
  created_by?: TestCreatorRef | null;
  created_t?: string;
}
export interface QuestionOption {
  id: number;
  text: string;
  image: string | null;
  is_correct?: boolean;
  order: number;
}
export interface TestQuestion {
  id: number;
  test_series: TestRef;
  text: string;
  image: string | null;
  answer_type: "single" | "multiple";
  marks: string | number;
  negative_marks: string | number;
  explanation?: string;
  order: number;
  options: QuestionOption[];
}
export interface OptionDraft {
  id?: number;
  text: string;
  image?: string | null;
  file?: File;
  is_correct: boolean;
  order: number;
}
export interface QuestionDraft {
  test_series: number;
  text: string;
  image?: string | null;
  file?: File;
  answer_type: "single" | "multiple";
  marks: string | number;
  negative_marks: string | number;
  explanation: string;
  order: number;
  options: OptionDraft[];
}
export interface PageInfo {
  page: number;
  per_page: number;
  more_records: boolean;
  total_records?: number;
}
export interface TestPage<T> {
  data: T[];
  info: PageInfo;
}

export function permitted(
  account: MyPermissions | null,
  module: TestModule,
  action: PermissionAction,
): boolean {
  return (
    !!account &&
    (account.is_admin === true ||
      account.permissions[module]?.[action] === true)
  );
}

/** Prefer the API user ID. Email is a fallback for older permission responses. */
export function ownsTest(
  series: TestSeries,
  accountEmail: string,
  accountId?: number,
): boolean {
  if (accountId !== undefined) {
    return (
      Number.isSafeInteger(accountId) &&
      accountId > 0 &&
      series.created_by?.id === accountId
    );
  }
  const creatorEmail =
    series.created_by?.email?.trim() || series.created_by?.name?.trim();
  return (
    !!accountEmail.trim() &&
    creatorEmail?.toLowerCase() === accountEmail.trim().toLowerCase()
  );
}

export function canManageTest(
  account: MyPermissions | null,
  series: TestSeries,
  accountEmail: string,
  action: PermissionAction,
): boolean {
  return (
    permitted(account, "test_series", action) &&
    (!!account?.is_admin || ownsTest(series, accountEmail, account?.id))
  );
}

export function canManageSubCategory(
  account: MyPermissions | null,
  record: TestSubCategory,
  action: PermissionAction,
): boolean {
  return (
    permitted(account, "test_sub_category", action) &&
    (!!account?.is_admin ||
      (Number.isSafeInteger(account?.id) &&
        (account?.id ?? 0) > 0 &&
        record.created_by?.id === account?.id))
  );
}

export function validateTestImage(
  file: Pick<File, "type" | "size">,
): string | null {
  if (!["image/jpeg", "image/png"].includes(file.type))
    return "Choose a JPG or PNG image.";
  if (file.size > 2 * 1024 * 1024) return "Images must be 2 MB or smaller.";
  return null;
}

export function validateQuestion(draft: QuestionDraft): string | null {
  if (!draft.text.trim() && !draft.file && !draft.image)
    return "Add question text or an image.";
  if (draft.options.length < 2 || draft.options.length > 10)
    return "Add between 2 and 10 options.";
  if (
    !Number.isFinite(Number(draft.marks)) ||
    Number(draft.marks) <= 0 ||
    String(draft.marks).trim() === ""
  )
    return "Marks must be greater than zero.";
  if (
    !Number.isFinite(Number(draft.negative_marks)) ||
    Number(draft.negative_marks) < 0 ||
    String(draft.negative_marks).trim() === ""
  )
    return "Negative marks must be zero or more.";
  if (!Number.isInteger(draft.order) || draft.order < 0)
    return "Question order must be a non-negative whole number.";
  for (const file of [
    draft.file,
    ...draft.options.map((option) => option.file),
  ]) {
    if (file) {
      const error = validateTestImage(file);
      if (error) return error;
    }
  }
  if (
    draft.options.some(
      (option) => !option.text.trim() && !option.file && !option.image,
    )
  )
    return "Each option needs text or an image.";
  const correct = draft.options.filter((option) => option.is_correct).length;
  if (draft.answer_type === "single" && correct !== 1)
    return "Select exactly one correct option.";
  if (draft.answer_type === "multiple" && correct < 1)
    return "Select at least one correct option.";
  return null;
}

export function questionPayload(
  draft: QuestionDraft,
): Record<string, unknown> | FormData {
  const error = validateQuestion(draft);
  if (error) throw new Error(error);
  const body = {
    test_series: draft.test_series,
    text: draft.text.trim(),
    answer_type: draft.answer_type,
    marks: String(draft.marks),
    negative_marks: String(draft.negative_marks),
    explanation: draft.explanation.trim(),
    order: draft.order,
    options: draft.options.map((option, index) => ({
      ...(option.id ? { id: option.id } : {}),
      text: option.text.trim(),
      is_correct: option.is_correct,
      order: index,
    })),
  };
  if (!draft.file && !draft.options.some((option) => option.file)) return body;
  const data = new FormData();
  for (const [key, value] of Object.entries(body))
    data.append(key, key === "options" ? JSON.stringify(value) : String(value));
  if (draft.file) data.append("image", draft.file);
  draft.options.forEach((option, index) => {
    if (option.file) data.append(`option_image_${index}`, option.file);
  });
  return data;
}
