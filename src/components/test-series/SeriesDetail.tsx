"use client";

import { useEffect, useRef, useState } from "react";
import BackLink from "@/components/common/BackLink";
import {
  canManageTest,
  ownsTest,
  type TestQuestion,
  type TestSeries,
} from "@/lib/test-series";
import {
  deleteTestRecord,
  getTestRecord,
  saveTestRecord,
} from "@/services/test-series.service";
import { notifySuccess } from "@/lib/notifications";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
import QuestionEditor, { QuestionImage } from "./QuestionEditor";
import SeriesForm from "./SeriesForm";
import { StudentTestOverview } from "./StudentTests";
import LeaderboardButton from "./Leaderboard";
import AttemptButton from "./AttemptButton";
import TestEngagement from "./TestEngagement";
import { FeedbackButton, SeriesFeedbackButton } from "./TestFeedback";
import TestCreator from "./TestCreator";
import {
  card,
  ConfirmDelete,
  ErrorNote,
  errorText,
  Flag,
  Pagination,
  primary,
  secondary,
  TestModal,
  useTestList,
} from "./TestUI";

export function QuestionCard({
  question,
  showAnswers,
  onEdit,
  onDelete,
}: {
  question: TestQuestion;
  showAnswers: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  return (
    <article className={card}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-brand-navy">
            Question #{question.id} · Order {question.order}
          </span>
          <Flag active>
            {question.answer_type === "single"
              ? "Single answer"
              : "Multiple answers"}
          </Flag>
        </div>
        <span className="text-xs text-gray-500">
          {question.marks} marks · −{question.negative_marks} incorrect
        </span>
      </div>
      {question.text && (
        <p className="whitespace-pre-wrap break-words text-sm leading-7 text-gray-800">
          {question.text}
        </p>
      )}
      <QuestionImage url={question.image} alt="Question diagram" />
      <ol className="mt-5 space-y-2">
        {question.options.map((option, index) => (
          <li
            key={option.id}
            className={`rounded-xl border p-3 ${showAnswers && option.is_correct ? "border-green-200 bg-green-50" : "border-gray-200 bg-gray-50/50"}`}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-gray-500">
                {String.fromCharCode(65 + index)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-gray-700">
                  {option.text}
                </p>
                <QuestionImage
                  url={option.image}
                  alt={`Option ${String.fromCharCode(65 + index)} diagram`}
                />
              </div>
              {showAnswers && option.is_correct && (
                <span className="text-xs font-semibold text-green-700">
                  Correct
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>
      {showAnswers && question.explanation && (
        <div className="mt-4 rounded-xl bg-orange-50 p-4">
          <h3 className="text-xs font-semibold text-brand-navy">Explanation</h3>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-gray-600">
            {question.explanation}
          </p>
        </div>
      )}
      {(onEdit || onDelete) && (
        <div className="mt-4 flex gap-3 border-t border-gray-100 pt-4">
          {onEdit && (
            <button type="button" onClick={onEdit} className={secondary}>
              Edit question
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="text-sm font-semibold text-red-600"
            >
              Delete
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function QuestionPreview({
  series,
  onClose,
}: {
  series: TestSeries;
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const list = useTestList("questions", {
    page,
    filter: `test_series:eq:${series.id}`,
    sort: "order,id",
  });
  return (
    <TestModal title={`Preview · ${series.name}`} onClose={onClose}>
      <p className="mb-4 text-xs text-gray-500">
        Question preview · Correct answers and explanations are hidden.
      </p>
      <ErrorNote message={list.error} />
      {list.error && (
        <button type="button" onClick={list.refresh} className={secondary}>
          Try again
        </button>
      )}
      {list.loading ? (
        <p role="status">Loading preview…</p>
      ) : (
        <div className="space-y-4">
          {list.data.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              showAnswers={false}
            />
          ))}
          {!list.data.length && !list.error && (
            <p className="text-sm text-gray-500">No questions yet.</p>
          )}
        </div>
      )}
      {!list.error && (
        <Pagination
          count={list.data.length}
          info={list.info}
          busy={list.loading}
          onPage={setPage}
        />
      )}
    </TestModal>
  );
}

function Questions({
  series,
  refreshSeries,
}: {
  series: TestSeries;
  refreshSeries: () => void;
}) {
  const access = usePermissions();
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<TestQuestion | "new" | null>(null);
  const [deleting, setDeleting] = useState<TestQuestion | null>(null);
  const list = useTestList(
    "questions",
    { page, filter: `test_series:eq:${series.id}`, sort: "order,id" },
    access.can("test_series", "read"),
  );
  const showAnswers =
    !!access.account?.is_admin ||
    ownsTest(series, access.email, access.account?.id);
  const create = canManageTest(access.account, series, access.email, "create");
  const update = canManageTest(access.account, series, access.email, "update");
  const remove = canManageTest(access.account, series, access.email, "delete");
  function saved() {
    setEditor(null);
    list.refresh();
    refreshSeries();
  }
  return (
    <section className="mt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-brand-navy">Questions</h2>
          <p className="mt-1 text-xs text-gray-500">
            {showAnswers
              ? "Answer keys are visible to Admin and the test creator."
              : "Answer keys are private to Admin and the test creator."}
          </p>
        </div>
        {create && (
          <button
            type="button"
            onClick={() => setEditor("new")}
            className={primary}
          >
            Add question
          </button>
        )}
      </div>
      <ErrorNote message={list.error} />
      {list.error && (
        <button type="button" onClick={list.refresh} className={secondary}>
          Try again
        </button>
      )}
      {list.loading ? (
        <p role="status" className="py-8 text-sm text-gray-500">
          Loading questions…
        </p>
      ) : (
        !list.error && (
          <div className="space-y-4">
            {!list.data.length && (
              <p className={card}>
                No questions yet.
                {create && " Add the first question to this draft."}
              </p>
            )}
            {list.data.map((question) => (
              <QuestionCard
                key={question.id}
                question={question}
                showAnswers={showAnswers}
                onEdit={update ? () => setEditor(question) : undefined}
                onDelete={remove ? () => setDeleting(question) : undefined}
              />
            ))}
          </div>
        )
      )}
      {!list.error && (
        <Pagination
          count={list.data.length}
          info={list.info}
          busy={list.loading}
          onPage={setPage}
        />
      )}
      {editor && (
        <QuestionEditor
          series={series}
          record={editor === "new" ? undefined : editor}
          nextOrder={series.question_count}
          onClose={() => setEditor(null)}
          onSaved={saved}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title="Delete question"
          description="Delete this question and all its options? This cannot be undone."
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            if (!canManageTest(access.account, series, access.email, "delete"))
              throw new Error("You no longer have delete permission.");
            await deleteTestRecord("questions", deleting.id);
            setPage(1);
            list.refresh();
            refreshSeries();
            notifySuccess("Question deleted.", "question-delete");
          }}
        />
      )}
    </section>
  );
}

function Details({ id, basePath }: { id: number; basePath: string }) {
  const access = usePermissions();
  const [series, setSeries] = useState<TestSeries | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mutationError, setMutationError] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setError("");
      try {
        const record = await getTestRecord("series", id, controller.signal);
        if (!controller.signal.aborted) setSeries(record);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [id, revision]);
  function refresh() {
    setRevision((value) => value + 1);
  }
  async function togglePublish() {
    if (
      !series ||
      lock.current ||
      !canManageTest(access.account, series, access.email, "update")
    )
      return;
    if (!series.is_published && series.question_count < 1) {
      setMutationError("Add at least one question before publishing.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setMutationError("");
    try {
      await saveTestRecord(
        "series",
        { is_published: !series.is_published },
        series.id,
      );
      notifySuccess(
        series.is_published ? "Test moved to draft." : "Test published.",
        "test-publication",
      );
      refresh();
    } catch (error) {
      setMutationError(errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <BackLink href={basePath}>Test Series</BackLink>
      <ErrorNote message={error} />
      {error && (
        <button type="button" onClick={refresh} className={secondary}>
          Try again
        </button>
      )}
      {loading ? (
        <p role="status" className="py-8 text-sm text-gray-500">
          Loading test…
        </p>
      ) : (
        !error &&
        series && (
          <>
            <header className={`${card} mt-5`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="mb-3 flex flex-wrap gap-2">
                    <Flag active={series.is_published}>
                      {series.is_published ? "Published" : "Draft"}
                    </Flag>
                    {!series.is_active && <Flag>Inactive</Flag>}
                    <span className="py-1 text-xs text-gray-500">
                      {[series.category?.name, series.sub_category?.name]
                        .filter(Boolean)
                        .join(" / ")}
                    </span>
                  </div>
                  <h1 className="text-2xl font-bold text-brand-navy">
                    {series.name}
                  </h1>
                  <TestCreator creator={series.created_by} className="mt-2" />
                  <p className="mt-3 text-sm text-gray-500">
                    {series.question_count} questions
                    {series.duration_minutes != null
                      ? ` · ${series.duration_minutes} minutes`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(access.account?.is_admin ||
                    ownsTest(series, access.email, access.account?.id)) && (
                    <SeriesFeedbackButton series={series} />
                  )}
                  {access.account?.profile_type?.trim().toLowerCase() ===
                    "teacher" &&
                    !ownsTest(series, access.email, access.account?.id) && (
                      <AttemptButton series={series} />
                    )}
                  <LeaderboardButton series={series} />
                  <button
                    type="button"
                    onClick={() => setPreview(true)}
                    className={secondary}
                  >
                    Preview
                  </button>
                  {canManageTest(
                    access.account,
                    series,
                    access.email,
                    "update",
                  ) && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setEditing(true)}
                        className={secondary}
                      >
                        Edit test
                      </button>
                      <button
                        type="button"
                        disabled={
                          busy ||
                          (!series.is_published && series.question_count < 1)
                        }
                        onClick={() => void togglePublish()}
                        className={primary}
                      >
                        {busy
                          ? "Saving…"
                          : series.is_published
                            ? "Unpublish"
                            : "Publish test"}
                      </button>
                    </>
                  )}
                </div>
              </div>
              {series.description && (
                <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-gray-600">
                  {series.description}
                </p>
              )}
              {!series.is_published && series.question_count < 1 && (
                <p className="mt-4 text-xs text-amber-700">
                  A draft needs at least one question before it can be
                  published.
                </p>
              )}
              <ErrorNote message={mutationError} />
              <div className="mt-5">
                <TestEngagement series={series} />
              </div>
              {(series.is_attempted || (series.my_attempt_count ?? 0) > 0) && (
                <div className="mt-3">
                  <FeedbackButton test={series} />
                </div>
              )}
            </header>
            <Questions
              key={series.id}
              series={series}
              refreshSeries={refresh}
            />
            {editing && (
              <SeriesForm
                record={series}
                onClose={() => setEditing(false)}
                onSaved={() => {
                  setEditing(false);
                  refresh();
                }}
              />
            )}
            {preview && (
              <QuestionPreview
                series={series}
                onClose={() => setPreview(false)}
              />
            )}
          </>
        )
      )}
    </>
  );
}

export default function SeriesDetail({
  id,
  basePath = "/test-series",
}: {
  id: number;
  basePath?: string;
}) {
  const access = usePermissions();
  if (
    ["student", "parent"].includes(
      access.account?.profile_type?.toLowerCase() ?? "",
    )
  )
    return <StudentTestOverview id={id} />;
  return (
    <ModuleGate module="test_series" action="read">
      <Details key={id} id={id} basePath={basePath} />
    </ModuleGate>
  );
}
