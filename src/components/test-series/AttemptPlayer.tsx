"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import {
  attemptFinished,
  attemptRoutes,
  createAttemptWriter,
  nextSelection,
  secondsRemaining,
  type TestAttempt,
} from "@/lib/test-attempt";
import {
  getAttempt,
  saveAttemptAnswer,
  submitAttempt,
} from "@/services/test-attempt.service";
import { getTestRecord } from "@/services/test-series.service";
import { ownsTest } from "@/lib/test-series";
import { ModuleGate, usePermissions } from "./PermissionsProvider";
import { ErrorNote, errorText, secondary } from "./TestUI";
import {
  examStorageKey,
  restoreExamNavigation,
  type ExamNavigation,
} from "@/lib/exam-session";
import ExamWorkspace, { type ExamWorkspaceProps } from "./ExamWorkspace";
import AttemptResult from "./AttemptResult";
import FullscreenGate from "./FullscreenGate";
import { createExamFocusMonitor } from "@/lib/exam-focus";

function Player({ id }: { id: number }) {
  const access = usePermissions();
  const [attempt, setAttempt] = useState<TestAttempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [index, setIndex] = useState(0);
  const [anchor, setAnchor] = useState<{ seconds: number | null; at: number }>({
    seconds: null,
    at: 0,
  });
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState<{
    question: number;
    options: number[];
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [answerError, setAnswerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [navigation, setNavigation] = useState<ExamNavigation>({
    visited: [],
    reviewed: [],
  });
  const [dialog, setDialog] = useState<ExamWorkspaceProps["dialog"]>(null);
  const [fontSize, setFontSize] = useState(17);
  const navigationLoaded = useRef(false);
  const [focus] = useState(() =>
    createExamFocusMonitor(
      access.account?.id
        ? `tutornear:exam-focus:${access.account.id}:${id}`
        : undefined,
    ),
  );
  const focusState = useSyncExternalStore(
    focus.subscribe,
    focus.getSnapshot,
    focus.getServerSnapshot,
  );
  const [writer] = useState(() =>
    createAttemptWriter({ save: saveAttemptAnswer, submit: submitAttempt }),
  );
  const saveLock = useRef(false);
  const submitLock = useRef(false);
  const autoHandled = useRef<number | null>(null);
  const userId = access.account?.id;
  const routes = attemptRoutes(access.account?.profile_type);
  const canSave = access.can("test_attempt", "update");
  const canSubmit = access.can("test_attempt", "create");
  const finished = !!attempt && attemptFinished(attempt);
  const remaining = secondsRemaining(anchor.seconds, anchor.at, now);
  const expired = !finished && remaining === 0;
  const focusActive = !!attempt && !finished && !loading && !error;

  const apply = useCallback(
    (value: TestAttempt) => {
      if (!userId || value.user.id !== userId)
        throw new Error("You can only open your own test attempts here.");
      const received = Date.now();
      setAttempt(value);
      if (!navigationLoaded.current) {
        let stored: string | null = null;
        try {
          stored = window.localStorage.getItem(examStorageKey(userId, id));
        } catch {
          /* Review flags are optional when storage is unavailable. */
        }
        const restored = restoreExamNavigation(
          stored,
          value.questions.map((question) => question.id),
        );
        const position = Math.max(
          0,
          value.questions.findIndex(
            (question) => question.id === restored.currentQuestion,
          ),
        );
        setNavigation({
          ...restored,
          visited: [
            ...new Set([
              ...restored.visited,
              ...(value.questions[position]
                ? [value.questions[position].id]
                : []),
            ]),
          ],
        });
        setIndex(position);
        navigationLoaded.current = true;
      } else
        setIndex((current) =>
          Math.min(current, Math.max(0, value.questions.length - 1)),
        );
      setPending(null);
      setAnswerError("");
      setAnchor({ seconds: value.remaining_seconds ?? null, at: received });
      setNow(received);
      if (
        !attemptFinished(value) &&
        value.remaining_seconds != null &&
        value.remaining_seconds > 0
      )
        autoHandled.current = null;
    },
    [userId, id],
  );

  useEffect(() => {
    if (!attempt || !userId) return;
    try {
      window.localStorage.setItem(
        examStorageKey(userId, id),
        JSON.stringify({
          ...navigation,
          currentQuestion: attempt.questions[index]?.id,
        }),
      );
    } catch {
      /* Answers are still saved through the API. */
    }
  }, [attempt, userId, id, navigation, index]);

  useEffect(() => {
    focus.mount({ active: focusActive, release: finished || !!error });
    return () => focus.unmount();
  }, [focus, focusActive, finished, error]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const value = await getAttempt(id, controller.signal);
        if (controller.signal.aborted) return;
        if (!userId || value.user.id !== userId)
          throw new Error("You can only open your own test attempts here.");
        if (!attemptFinished(value)) {
          const series = await getTestRecord(
            "series",
            value.test_series.id,
            controller.signal,
          );
          if (!series.is_active)
            throw new Error("This test is inactive and cannot be attempted.");
          if (!series.is_published)
            throw new Error("This test is not publicly available.");
          if (
            access.account?.profile_type?.trim().toLowerCase() === "teacher" &&
            ownsTest(series, access.email, userId)
          )
            throw new Error(
              "Use My test series to preview tests you created. You can attempt tests from other creators.",
            );
        }
        if (!controller.signal.aborted) apply(value);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [id, revision, apply, userId, access.account?.profile_type, access.email]);

  useEffect(() => {
    if (finished || anchor.seconds == null || !attempt) return;
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [anchor.seconds, attempt, finished]);

  useEffect(() => {
    if (!pending && !saving && !submitting) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending, saving, submitting]);

  const finish = useCallback(
    async (automatic = false) => {
      if (
        submitLock.current ||
        !attempt ||
        attemptFinished(attempt) ||
        (!automatic && (pending || saveLock.current)) ||
        (!automatic && !focus.canInteract()) ||
        (!automatic && !canSubmit)
      )
        return;
      submitLock.current = true;
      setSubmitting(true);
      setSubmitError("");
      try {
        const value = canSubmit
          ? await writer.submit(id)
          : await getAttempt(id);
        apply(value);
        if (attemptFinished(value)) setCelebrate(true);
        setConfirm(false);
        if (!attemptFinished(value))
          setSubmitError(
            "Your result is not ready yet. Refresh to check the server time.",
          );
      } catch (error) {
        setSubmitError(errorText(error));
      } finally {
        submitLock.current = false;
        setSubmitting(false);
      }
    },
    [attempt, pending, canSubmit, writer, id, apply, focus],
  );

  useEffect(() => {
    if (loading || error || !expired || !attempt || autoHandled.current === id)
      return;
    autoHandled.current = id;
    void finish(true);
  }, [loading, error, expired, attempt, id, finish]);

  async function save(question: number, options: number[]) {
    if (
      !attempt ||
      finished ||
      expired ||
      saveLock.current ||
      submitLock.current ||
      !focus.canInteract() ||
      !canSave
    )
      return;
    saveLock.current = true;
    setSaving(true);
    setAnswerError("");
    setPending({ question, options });
    try {
      const saved = await writer.save(id, question, options);
      const received = Date.now();
      setAttempt((current) =>
        current && !attemptFinished(current)
          ? {
              ...current,
              questions: current.questions.map((item) =>
                item.id === question
                  ? { ...item, selected_options: options }
                  : item,
              ),
            }
          : current,
      );
      setAnchor({ seconds: saved.remaining_seconds, at: received });
      setNow(received);
      setPending(null);
    } catch (error) {
      setAnswerError(`Answer not saved. ${errorText(error)}`);
      // A save may finalize an expired attempt. Read its authoritative result.
      try {
        const latest = await getAttempt(id);
        if (attemptFinished(latest)) apply(latest);
      } catch {
        /* Keep the local choice visible for retry. */
      }
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  if (loading)
    return (
      <p role="status" className="py-8">
        Loading test…
      </p>
    );
  if (error || !attempt)
    return (
      <div>
        <ErrorNote message={error || "Attempt not found."} />
        <button
          type="button"
          className={secondary}
          onClick={() => setRevision((value) => value + 1)}
        >
          Try again
        </button>
        <Link href={routes.catalog} className={`${secondary} ml-2`}>
          All tests
        </Link>
      </div>
    );
  const question =
    attempt.questions[
      Math.min(index, Math.max(0, attempt.questions.length - 1))
    ];
  const selected =
    pending?.question === question?.id
      ? pending.options
      : (question?.selected_options ?? []);
  const blocked = saving || submitting || !!pending;
  function go(position: number) {
    if (
      (!finished && !focus.canInteract()) ||
      blocked ||
      saveLock.current ||
      submitLock.current ||
      position < 0 ||
      position >= attempt!.questions.length
    )
      return;
    const target = attempt!.questions[position];
    setIndex(position);
    setNavigation((current) => ({
      ...current,
      visited: [...new Set([...current.visited, target.id])],
    }));
  }
  function moveNext(review: boolean) {
    if (
      !focus.canInteract() ||
      blocked ||
      saveLock.current ||
      submitLock.current ||
      expired ||
      !canSave ||
      !question
    )
      return;
    setNavigation((current) => ({
      ...current,
      reviewed: review
        ? [...new Set([...current.reviewed, question.id])]
        : current.reviewed.filter((id) => id !== question.id),
    }));
    if (index < attempt!.questions.length - 1) go(index + 1);
  }
  if (finished)
    return (
      <AttemptResult
        attempt={attempt}
        index={index}
        onGo={go}
        celebrate={celebrate}
        catalogHref={routes.catalog}
        attemptsHref={routes.attempts}
      />
    );
  if (!focusState.ready || !focus.canInteract())
    return (
      <FullscreenGate
        title={attempt.test_series.name}
        focus={focusState}
        remaining={remaining}
        attemptsHref={routes.attempts}
        pending={blocked}
        message={answerError || submitError}
        onEnter={() => void focus.enter()}
        onExit={(event) => {
          if (blocked) {
            event.preventDefault();
            setAnswerError(
              "Return to full screen to save or discard your pending answer before leaving.",
            );
          }
        }}
      />
    );
  return (
    <ExamWorkspace
      attemptsHref={routes.attempts}
      attempt={attempt}
      index={index}
      navigation={navigation}
      remaining={remaining}
      selected={selected}
      saving={saving}
      submitting={submitting}
      pending={!!pending}
      canSave={canSave}
      canSubmit={canSubmit}
      answerError={answerError}
      submitError={submitError}
      confirm={confirm}
      dialog={dialog}
      fontSize={fontSize}
      onGo={go}
      onSelect={(option) => {
        if (!blocked && !expired && canSave && question)
          void save(question.id, nextSelection(question, selected, option));
      }}
      onSaveNext={() => moveNext(false)}
      onReviewNext={() => moveNext(true)}
      onClear={() => {
        if (question) void save(question.id, []);
      }}
      onSubmit={() => void finish(expired)}
      onConfirm={(value) => {
        setSubmitError("");
        setConfirm(value);
      }}
      onRetry={() => {
        if (pending) void save(pending.question, pending.options);
      }}
      onDiscard={() => {
        setPending(null);
        setAnswerError("");
      }}
      onDialog={setDialog}
      onFont={(change) =>
        setFontSize((value) => Math.min(23, Math.max(15, value + change)))
      }
      onExit={(event) => {
        if (blocked) {
          event.preventDefault();
          setAnswerError("Save or discard your pending answer before leaving.");
        }
      }}
    />
  );
}

export default function AttemptPlayer({ id }: { id: number }) {
  return (
    <ModuleGate module="test_attempt" action="read">
      <Player key={id} id={id} />
    </ModuleGate>
  );
}
