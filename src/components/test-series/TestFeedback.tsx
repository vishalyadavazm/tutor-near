"use client";

import { useEffect, useRef, useState } from "react";
import { FiFlag } from "react-icons/fi";
import Link from "next/link";
import Select from "@/components/ui/Select";
import {
  feedbackAccess,
  feedbackTypes,
  type FeedbackStatus,
  type FeedbackType,
  type TestFeedback,
} from "@/lib/test-community";
import {
  ownsTest,
  type TestPage,
  type TestRef,
  type TestSeries,
} from "@/lib/test-series";
import type { AttemptQuestion } from "@/lib/test-attempt";
import {
  createTestFeedback,
  deleteTestFeedback,
  getTestFeedback,
  replyToTestFeedback,
  updateTestFeedback,
} from "@/services/test-community.service";
import { getAttempt } from "@/services/test-attempt.service";
import { notifySuccess } from "@/lib/notifications";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
import {
  card,
  ConfirmDelete,
  ErrorNote,
  errorText,
  input,
  Pagination,
  primary,
  secondary,
  TestModal,
} from "./TestUI";

function FeedbackForm({
  test,
  attemptId,
  questionId,
  questions = [],
  record,
  timerRunning = false,
  onClose,
  onSaved,
}: {
  test: TestRef;
  attemptId?: number;
  questionId?: number;
  questions?: AttemptQuestion[];
  record?: TestFeedback;
  timerRunning?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const access = usePermissions();
  const [type, setType] = useState<FeedbackType>(record?.type ?? "other");
  const [message, setMessage] = useState(record?.message ?? "");
  const [question, setQuestion] = useState(
    String(record?.question ?? questionId ?? ""),
  );
  const [loadedQuestions, setLoadedQuestions] =
    useState<AttemptQuestion[]>(questions);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const canReadAttempts = access.can("test_attempt", "read");
  useEffect(() => {
    if (!record?.attempt || !canReadAttempts || questions.length) return;
    const controller = new AbortController();
    void getAttempt(record.attempt, controller.signal)
      .then((data) => {
        if (
          !controller.signal.aborted &&
          data.user.id === access.account?.id &&
          data.test_series.id === test.id
        )
          setLoadedQuestions(data.questions);
      })
      .catch(() => {
        /* A reporter can still edit their message without attempt read access. */
      });
    return () => controller.abort();
  }, [
    record?.attempt,
    canReadAttempts,
    questions.length,
    access.account?.id,
    test.id,
  ]);
  const fallbackQuestion = record?.question ?? questionId;
  const options = [
    { value: "", label: "Entire test" },
    ...loadedQuestions.map((item, index) => ({
      value: String(item.id),
      label: `Question ${index + 1}`,
    })),
    ...(fallbackQuestion &&
    !loadedQuestions.some((item) => item.id === fallbackQuestion)
      ? [{ value: String(fallbackQuestion), label: "Reported question" }]
      : []),
  ];
  return (
    <TestModal
      title={record ? "Edit feedback" : "Report an issue"}
      busy={busy}
      onClose={onClose}
    >
      <p className="mb-4 text-sm font-semibold text-brand-navy">{test.name}</p>
      {timerRunning && (
        <p className="mb-4 text-xs text-orange-700">
          Your test timer continues while you write feedback.
        </p>
      )}
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (lock.current || !message.trim()) return;
          lock.current = true;
          setBusy(true);
          setError("");
          try {
            const payload = {
              type,
              message,
              question: question ? Number(question) : record ? null : undefined,
            };
            if (record) await updateTestFeedback(record.id, payload);
            else await createTestFeedback(test.id, payload, attemptId);
            notifySuccess(
              record ? "Feedback updated." : "Feedback sent.",
              "test-feedback",
            );
            onSaved();
          } catch (error) {
            setError(errorText(error));
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} className="space-y-4">
          <label className="block text-sm font-medium">
            Issue type
            <Select
              aria-label="Issue type"
              value={type}
              options={[...feedbackTypes]}
              onValueChange={(value) => setType(value as FeedbackType)}
              className="mt-1.5 w-full"
            />
          </label>
          <label className="block text-sm font-medium">
            Applies to
            <Select
              aria-label="Feedback question"
              value={question}
              options={options}
              onValueChange={setQuestion}
              className="mt-1.5 w-full"
            />
          </label>
          <label className="block text-sm font-medium">
            Describe the issue
            <textarea
              className={input}
              rows={5}
              required
              maxLength={2000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Explain what needs to be corrected."
            />
          </label>
          <p className="text-right text-xs text-gray-400">
            {message.length} / 2000
          </p>
        </fieldset>
        <ErrorNote message={error} />
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            className={secondary}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || !message.trim()}
            className={primary}
          >
            {busy ? "Sending…" : record ? "Save feedback" : "Send feedback"}
          </button>
        </div>
      </form>
    </TestModal>
  );
}

export function FeedbackButton(props: {
  test: TestRef;
  attemptId?: number;
  questionId?: number;
  questions?: AttemptQuestion[];
  timerRunning?: boolean;
}) {
  const access = usePermissions();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`${secondary} text-xs`}
        disabled={!access.account?.id}
        onClick={() => setOpen(true)}
      >
        <FiFlag aria-hidden="true" />
        Report an issue
      </button>
      {open && (
        <FeedbackForm
          {...props}
          onClose={() => setOpen(false)}
          onSaved={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ReplyForm({
  record,
  onClose,
  onSaved,
}: {
  record: TestFeedback;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState<FeedbackStatus>(record.status);
  const [reply, setReply] = useState(record.reply ?? "");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  return (
    <TestModal title="Reply to feedback" onClose={onClose} busy={busy}>
      <p className="mb-5 whitespace-pre-wrap break-words rounded-xl bg-gray-50 p-4 text-sm leading-6">
        {record.message}
      </p>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (lock.current) return;
          lock.current = true;
          setBusy(true);
          setError("");
          try {
            await replyToTestFeedback(record.id, status, reply);
            notifySuccess("Feedback updated.", "test-feedback-reply");
            onSaved();
          } catch (error) {
            setError(errorText(error));
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} className="space-y-4">
          <label className="block text-sm font-medium">
            Status
            <Select
              value={status}
              aria-label="Feedback status"
              className="mt-1.5 w-full"
              onValueChange={(value) => setStatus(value as FeedbackStatus)}
              options={[
                { value: "open", label: "Open" },
                { value: "resolved", label: "Resolved" },
                { value: "rejected", label: "Rejected" },
              ]}
            />
          </label>
          <label className="block text-sm font-medium">
            Reply
            <textarea
              rows={4}
              maxLength={2000}
              className={input}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
            />
          </label>
        </fieldset>
        <ErrorNote message={error} />
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            className={secondary}
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button type="submit" className={primary} disabled={busy}>
            {busy ? "Saving…" : "Save reply and status"}
          </button>
        </div>
      </form>
    </TestModal>
  );
}

function FeedbackList({
  series,
  testId,
}: {
  series?: TestSeries;
  testId?: number;
}) {
  const access = usePermissions();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<FeedbackStatus | "">("");
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<TestPage<TestFeedback> | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<TestFeedback | null>(null);
  const [replying, setReplying] = useState<TestFeedback | null>(null);
  const [deleting, setDeleting] = useState<TestFeedback | null>(null);
  const refresh = () => setRevision((value) => value + 1);
  const userId = access.account?.id;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setBusy(true);
      setError("");
      try {
        const result = await getTestFeedback(
          page,
          { testId: series?.id ?? testId, status: status || undefined },
          controller.signal,
        );
        if (!controller.signal.aborted) setData(result);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [page, status, revision, series?.id, testId, userId]);
  const ownSeries = !!series && ownsTest(series, access.email, userId);
  return (
    <section>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          {series ? (
            <h2 className="text-xl font-bold text-brand-navy">Test feedback</h2>
          ) : (
            <h1 className="text-2xl font-bold text-brand-navy">
              Test feedback
            </h1>
          )}
          <p className="mt-2 text-sm text-gray-500">
            Track your reports and respond to feedback on tests you created.
          </p>
        </div>
        <button
          type="button"
          className={secondary}
          disabled={busy}
          onClick={refresh}
        >
          Refresh
        </button>
      </div>
      <Select
        aria-label="Filter feedback status"
        className="mb-5 w-52"
        value={status}
        onValueChange={(v) => {
          setStatus(v as FeedbackStatus | "");
          setPage(1);
        }}
        options={[
          { value: "", label: "All statuses" },
          { value: "open", label: "Open" },
          { value: "resolved", label: "Resolved" },
          { value: "rejected", label: "Rejected" },
        ]}
      />
      <ErrorNote message={error} />
      {error && (
        <button type="button" onClick={refresh} className={secondary}>
          Try again
        </button>
      )}
      {busy ? (
        <p role="status" className="py-8 text-sm text-gray-500">
          Loading feedback…
        </p>
      ) : (
        !error && (
          <div className="space-y-4">
            {!data?.data.length && <p className={card}>No feedback found.</p>}
            {data?.data.map((record) => {
              const can = feedbackAccess(record, access.account, ownSeries);
              const mine = record.user.id === userId;
              return (
                <article key={record.id} className={card}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-brand-navy">
                        {record.test_series.name}
                      </h3>
                      <p className="mt-1 text-xs text-gray-500">
                        {feedbackTypes.find((t) => t.value === record.type)
                          ?.label ?? "Other"}{" "}
                        ·{" "}
                        {mine
                          ? "Your report"
                          : record.user.name && !record.user.name.includes("@")
                            ? record.user.name
                            : "Learner"}
                        {record.question
                          ? " · Question issue"
                          : " · Entire test"}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${record.status === "resolved" ? "bg-emerald-50 text-emerald-700" : record.status === "rejected" ? "bg-red-50 text-red-700" : "bg-orange-50 text-orange-700"}`}
                    >
                      {record.status}
                    </span>
                  </div>
                  <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-gray-700">
                    {record.message}
                  </p>
                  {record.reply && (
                    <div className="mt-4 rounded-xl bg-gray-50 p-4">
                      <p className="text-xs font-semibold text-brand-navy">
                        Creator / Admin reply
                      </p>
                      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-gray-600">
                        {record.reply}
                      </p>
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {can.edit && (
                      <button
                        type="button"
                        className={secondary}
                        onClick={() => setEditing(record)}
                      >
                        Edit
                      </button>
                    )}
                    {can.reply && (
                      <button
                        type="button"
                        className={primary}
                        onClick={() => setReplying(record)}
                      >
                        Reply / update status
                      </button>
                    )}
                    {can.remove && (
                      <button
                        type="button"
                        className={`${secondary} text-red-600`}
                        onClick={() => setDeleting(record)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}
      {data && !error && (
        <Pagination
          count={data.data.length}
          info={data.info}
          busy={busy}
          onPage={setPage}
        />
      )}
      {editing && (
        <FeedbackForm
          test={editing.test_series}
          record={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
      {replying && (
        <ReplyForm
          record={replying}
          onClose={() => setReplying(null)}
          onSaved={() => {
            setReplying(null);
            refresh();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title="Delete feedback"
          description="Delete this feedback report?"
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            if (!feedbackAccess(deleting, access.account, ownSeries).remove)
              throw new Error("This feedback can no longer be deleted.");
            await deleteTestFeedback(deleting.id);
            setDeleting(null);
            if (data?.data.length === 1 && page > 1) setPage(page - 1);
            else refresh();
          }}
        />
      )}
    </section>
  );
}

export default function TestFeedbackManager({
  series,
  testId,
  adminOnly = false,
}: {
  series?: TestSeries;
  testId?: number;
  adminOnly?: boolean;
}) {
  return (
    <ModuleGate adminOnly={adminOnly}>
      <FeedbackList series={series} testId={testId} />
    </ModuleGate>
  );
}

export function SeriesFeedbackButton({ series }: { series: TestSeries }) {
  return (
    <Link
      className={secondary}
      href={`/test-series/feedback?test_series=${series.id}`}
    >
      Test feedback
    </Link>
  );
}
