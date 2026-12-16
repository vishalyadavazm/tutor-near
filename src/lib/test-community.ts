import type { MyPermissions, TestRef, TestSeries } from "./test-series";

export const feedbackTypes = [
  { value: "wrong_answer", label: "Incorrect answer key" },
  { value: "wrong_question", label: "Incorrect question" },
  { value: "typo", label: "Typo" },
  { value: "image_issue", label: "Image issue" },
  { value: "other", label: "Other" },
] as const;
export type FeedbackType = (typeof feedbackTypes)[number]["value"];
export type FeedbackStatus = "open" | "resolved" | "rejected";
export interface TestFeedback {
  id: number;
  test_series: TestRef;
  question: number | null;
  attempt: number | null;
  user: TestRef;
  type: FeedbackType;
  message: string;
  status: FeedbackStatus;
  reply: string;
  replied_by: TestRef | null;
  replied_at: string | null;
  created_t: string;
  modified_t?: string;
}
export interface FeedbackInput {
  type: FeedbackType;
  message: string;
  question?: number | null;
}
export interface TestReview {
  id: number;
  test_series: TestRef;
  user: TestRef;
  rating: number;
  review: string;
  created_t: string;
}
export interface SavedTest {
  id: number;
  test_series: TestRef;
  created_t: string;
  test_series_detail: TestSeries | null;
}

/** The API exposes only the reporter's own reports and reports on their tests. */
export function feedbackAccess(
  record: TestFeedback,
  account: MyPermissions | null,
  ownsSeries = false,
) {
  const reporter = !!account?.id && record.user.id === account.id;
  const admin = account?.is_admin === true;
  return {
    edit: reporter && record.status === "open",
    remove: admin || (reporter && record.status === "open"),
    reply: !!account && (admin || ownsSeries || (!!account.id && !reporter)),
  };
}
