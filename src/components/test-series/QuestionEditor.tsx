"use client";

import { useEffect, useId, useRef, useState } from "react";
import Select from "@/components/ui/Select";
import {
  canManageTest,
  validateQuestion,
  validateTestImage,
  type QuestionDraft,
  type OptionDraft,
  type TestQuestion,
  type TestSeries,
} from "@/lib/test-series";
import { saveQuestion } from "@/services/test-series.service";
import { notifySuccess } from "@/lib/notifications";
import { usePermissions } from "./PermissionsProvider";
import {
  ErrorNote,
  errorText,
  input,
  primary,
  secondary,
  TestModal,
} from "./TestUI";

export function QuestionImage({
  url,
  file,
  alt,
}: {
  url?: string | null;
  file?: File;
  alt: string;
}) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!file || !image.current) return;
    const objectUrl = URL.createObjectURL(file);
    image.current.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return file || url ? (
    <img
      ref={image}
      src={file ? undefined : url?.replace(/^http:\/\//i, "https://")}
      alt={alt}
      className="mt-3 max-h-64 max-w-full rounded-lg border border-gray-200 bg-white object-contain"
    />
  ) : null;
}

const emptyOption = (order: number): OptionDraft => ({
  text: "",
  is_correct: false,
  order,
});

export default function QuestionEditor({
  series,
  record,
  nextOrder,
  onSaved,
  onClose,
}: {
  series: TestSeries;
  record?: TestQuestion;
  nextOrder: number;
  onSaved: () => void;
  onClose: () => void;
}) {
  const access = usePermissions();
  const id = useId();
  const [draft, setDraft] = useState<QuestionDraft>(() => ({
    test_series: series.id,
    text: record?.text ?? "",
    image: record?.image,
    answer_type: record?.answer_type ?? "single",
    marks: record?.marks ?? "1",
    negative_marks: record?.negative_marks ?? "0",
    explanation: record?.explanation ?? "",
    order: record?.order ?? nextOrder,
    options: record
      ? record.options.map((option) => ({
          ...option,
          is_correct: option.is_correct === true,
        }))
      : [emptyOption(0), emptyOption(1)],
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const [optionKeys, setOptionKeys] = useState(() =>
    draft.options.map((_, index) => `initial-${index}`),
  );
  const nextKey = useRef(0);
  function changeOption(index: number, change: Partial<OptionDraft>) {
    setDraft((current) => ({
      ...current,
      options: current.options.map((option, i) =>
        i === index ? { ...option, ...change } : option,
      ),
    }));
  }
  function chooseImage(file: File | undefined, index?: number) {
    if (!file) return;
    const error = validateTestImage(file);
    if (error) {
      setError(error);
      return;
    }
    setError("");
    if (index == null) setDraft((current) => ({ ...current, file }));
    else changeOption(index, { file });
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    if (
      !canManageTest(
        access.account,
        series,
        access.email,
        record ? "update" : "create",
      )
    ) {
      setError("You no longer have permission to save questions in this test.");
      return;
    }
    const error = validateQuestion(draft);
    if (error) {
      setError(error);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await saveQuestion(draft, record?.id);
      notifySuccess("Question saved.", "question-save");
      onSaved();
    } catch (error) {
      setError(errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <TestModal
      title={record ? "Edit question" : "Add question"}
      busy={busy}
      onClose={onClose}
    >
      <form onSubmit={save}>
        <p className="mb-4 text-sm text-gray-500">{series.name}</p>
        <fieldset disabled={busy} className="space-y-5">
          <label className="block text-sm font-medium text-brand-navy">
            Question
            <textarea
              value={draft.text}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  text: event.target.value,
                }))
              }
              rows={4}
              className={input}
              placeholder="Enter the question, or upload an image below."
            />
          </label>
          <div>
            <label
              htmlFor={`${id}-question-image`}
              className="text-sm font-medium text-brand-navy"
            >
              Question image (optional)
            </label>
            <input
              id={`${id}-question-image`}
              type="file"
              accept="image/jpeg,image/png"
              onChange={(event) => {
                chooseImage(event.target.files?.[0]);
                event.target.value = "";
              }}
              className="mt-2 block w-full text-xs text-gray-500 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-2 file:font-medium file:text-brand-orange"
            />
            <p className="mt-2 text-xs text-gray-400">
              JPG or PNG · Max 2 MB. Choose a new image to replace an existing
              image.
            </p>
            <QuestionImage
              file={draft.file}
              url={draft.image}
              alt="Question diagram"
            />
            {draft.file && (
              <button
                type="button"
                onClick={() =>
                  setDraft((current) => ({ ...current, file: undefined }))
                }
                className="mt-2 text-xs text-brand-orange underline"
              >
                Undo new image
              </button>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-brand-navy">
              Answer type
              <Select
                aria-label="Answer type"
                disabled={busy}
                value={draft.answer_type}
                onValueChange={(value) =>
                  setDraft((current) => ({
                    ...current,
                    answer_type: value as "single" | "multiple",
                    options: current.options.map((option, index) => ({
                      ...option,
                      is_correct:
                        value === "single"
                          ? index ===
                            current.options.findIndex((item) => item.is_correct)
                          : option.is_correct,
                    })),
                  }))
                }
                options={[
                  { value: "single", label: "Single correct answer" },
                  { value: "multiple", label: "Multiple correct answers" },
                ]}
                className="mt-1.5"
              />
            </label>
            <label className="text-sm font-medium text-brand-navy">
              Question order
              <input
                type="number"
                min={0}
                step={1}
                value={Number.isNaN(draft.order) ? "" : draft.order}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    order:
                      event.target.value === ""
                        ? NaN
                        : Number(event.target.value),
                  }))
                }
                required
                className={input}
              />
            </label>
            <label className="text-sm font-medium text-brand-navy">
              Marks
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={draft.marks}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    marks: event.target.value,
                  }))
                }
                className={input}
              />
            </label>
            <label className="text-sm font-medium text-brand-navy">
              Negative marks
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={draft.negative_marks}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    negative_marks: event.target.value,
                  }))
                }
                className={input}
              />
            </label>
          </div>
          <section>
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold text-brand-navy">Answer options</h3>
              <span className="text-xs text-gray-500">
                {draft.options.length} / 10
              </span>
            </div>
            <p className="mb-3 mt-1 text-xs text-gray-500">
              {draft.answer_type === "single"
                ? "Select exactly one correct option."
                : "Select all correct options (at least one)."}
            </p>
            <div className="space-y-3">
              {draft.options.map((option, index) => (
                <div
                  key={optionKeys[index]}
                  className="rounded-xl border border-gray-200 p-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs font-semibold text-brand-navy">
                      <input
                        type={
                          draft.answer_type === "single" ? "radio" : "checkbox"
                        }
                        name={`${id}-correct`}
                        checked={option.is_correct}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            options: current.options.map((item, i) => ({
                              ...item,
                              is_correct:
                                i === index
                                  ? event.target.checked
                                  : current.answer_type === "single"
                                    ? false
                                    : item.is_correct,
                            })),
                          }))
                        }
                        className="h-4 w-4 accent-brand-orange"
                      />
                      Option {String.fromCharCode(65 + index)} · Correct answer
                    </label>
                    <button
                      type="button"
                      disabled={draft.options.length <= 2}
                      onClick={() => {
                        setOptionKeys((keys) =>
                          keys.filter((_, i) => i !== index),
                        );
                        setDraft((current) => ({
                          ...current,
                          options: current.options.filter(
                            (_, i) => i !== index,
                          ),
                        }));
                      }}
                      className="text-xs font-semibold text-red-600 disabled:opacity-30"
                    >
                      Remove
                    </button>
                  </div>
                  <textarea
                    aria-label={`Option ${String.fromCharCode(65 + index)} text`}
                    rows={2}
                    value={option.text}
                    onChange={(event) =>
                      changeOption(index, { text: event.target.value })
                    }
                    className={input}
                    placeholder="Option text (or upload an image)"
                  />
                  <label
                    htmlFor={`${id}-option-${index}`}
                    className="mt-3 block text-xs text-gray-500"
                  >
                    Option image
                  </label>
                  <input
                    id={`${id}-option-${index}`}
                    type="file"
                    accept="image/jpeg,image/png"
                    onChange={(event) => {
                      chooseImage(event.target.files?.[0], index);
                      event.target.value = "";
                    }}
                    className="mt-2 block w-full text-xs text-gray-500 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-2 file:text-brand-orange"
                  />
                  <QuestionImage
                    file={option.file}
                    url={option.image}
                    alt={`Option ${String.fromCharCode(65 + index)} diagram`}
                  />
                  {option.file && (
                    <button
                      type="button"
                      onClick={() => changeOption(index, { file: undefined })}
                      className="mt-2 text-xs text-brand-orange underline"
                    >
                      Undo new image
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              disabled={draft.options.length >= 10}
              onClick={() => {
                const key = `new-${nextKey.current++}`;
                setOptionKeys((keys) => [...keys, key]);
                setDraft((current) => ({
                  ...current,
                  options: [
                    ...current.options,
                    emptyOption(current.options.length),
                  ],
                }));
              }}
              className={`${secondary} mt-3`}
            >
              Add option
            </button>
          </section>
          <label className="block text-sm font-medium text-brand-navy">
            Answer explanation (optional)
            <textarea
              rows={3}
              value={draft.explanation}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  explanation: event.target.value,
                }))
              }
              className={input}
            />
          </label>
          {record && (
            <p className="text-xs leading-5 text-amber-700">
              Saving replaces this question’s option list. Removed options will
              be deleted.
            </p>
          )}
        </fieldset>
        <ErrorNote message={error} />
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={secondary}
          >
            Cancel
          </button>
          <button type="submit" disabled={busy} className={primary}>
            {busy ? "Saving…" : "Save question"}
          </button>
        </div>
      </form>
    </TestModal>
  );
}
