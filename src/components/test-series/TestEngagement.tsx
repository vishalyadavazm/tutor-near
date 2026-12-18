"use client";

import { useEffect, useRef, useState } from "react";
import { FiBookmark, FiHeart, FiStar } from "react-icons/fi";
import { ownsTest, type TestPage, type TestSeries } from "@/lib/test-series";
import type { TestReview } from "@/lib/test-community";
import {
  getTestReviews,
  rateTest,
  setTestLiked,
  setTestSaved,
} from "@/services/test-community.service";
import { getTestRecord } from "@/services/test-series.service";
import { notifySuccess } from "@/lib/notifications";
import { usePermissions } from "./PermissionsProvider";
import {
  ErrorNote,
  errorText,
  input,
  Pagination,
  primary,
  secondary,
  TestModal,
} from "./TestUI";

function Reviews({ testId, onClose }: { testId: number; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<TestPage<TestReview> | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setBusy(true);
      setError("");
      try {
        const result = await getTestReviews(testId, page, controller.signal);
        if (!controller.signal.aborted) setData(result);
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [testId, page, revision]);
  return (
    <TestModal title="Test ratings and reviews" onClose={onClose}>
      <ErrorNote message={error} />
      {error && (
        <button className={secondary} onClick={() => setRevision((v) => v + 1)}>
          Try again
        </button>
      )}
      {busy ? (
        <p role="status">Loading reviews…</p>
      ) : (
        !error && (
          <div className="divide-y divide-gray-100">
            {!data?.data.length && (
              <p className="py-5 text-sm text-gray-500">No reviews yet.</p>
            )}
            {data?.data.map((review) => (
              <article key={review.id} className="py-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="text-sm font-semibold text-brand-navy">
                    {review.user.name && !review.user.name.includes("@")
                      ? review.user.name
                      : "Learner"}
                  </h3>
                  <span className="inline-flex items-center gap-1 text-sm text-amber-600">
                    <FiStar aria-hidden="true" />
                    {review.rating} / 5
                  </span>
                </div>
                {review.review && (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-gray-600">
                    {review.review}
                  </p>
                )}
              </article>
            ))}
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
    </TestModal>
  );
}

function RatingForm({
  busy,
  error,
  onClose,
  onSave,
}: {
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (rating: number, review: string) => void;
}) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  return (
    <TestModal title="Rate this test" busy={busy} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (rating && !busy) onSave(rating, review);
        }}
      >
        <fieldset disabled={busy}>
          <legend className="text-sm font-medium text-brand-navy">
            Your rating
          </legend>
          <div className="mt-3 flex gap-2">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                aria-label={`Rate ${value} out of 5`}
                aria-pressed={rating === value}
                onClick={() => setRating(value)}
                className={`rounded-lg p-2 focus-visible:outline-2 focus-visible:outline-brand-orange ${value <= rating ? "text-amber-500" : "text-gray-300"}`}
              >
                <FiStar
                  className={`h-7 w-7 ${value <= rating ? "fill-current" : ""}`}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
          <label className="mt-5 block text-sm font-medium">
            Review <span className="font-normal text-gray-400">(optional)</span>
            <textarea
              className={input}
              rows={4}
              value={review}
              onChange={(e) => setReview(e.target.value)}
            />
          </label>
        </fieldset>
        <p className="mt-3 text-xs text-gray-500">
          You can rate a test once. Your rating cannot be changed or deleted.
        </p>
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
          <button type="submit" disabled={!rating || busy} className={primary}>
            {busy ? "Saving…" : "Submit rating"}
          </button>
        </div>
      </form>
    </TestModal>
  );
}

export default function TestEngagement({
  series,
  finished = false,
  compact = false,
}: {
  series: TestSeries;
  finished?: boolean;
  compact?: boolean;
}) {
  const access = usePermissions();
  const [change, setChange] = useState<{
    source: TestSeries;
    userId?: number;
    record: TestSeries;
  } | null>(null);
  const current =
    change?.source === series && change.userId === access.account?.id
      ? change.record
      : series;
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const [reviews, setReviews] = useState(false);
  const [rating, setRating] = useState(false);
  const own = ownsTest(current, access.email, access.account?.id);
  const canReact =
    !!access.account?.id &&
    !own &&
    current.is_published &&
    current.is_active &&
    (finished || current.is_attempted === true);
  const canSave =
    !!access.account?.id &&
    (current.is_saved || own || (current.is_published && current.is_active));
  const update = (record: TestSeries) =>
    setChange({ source: series, userId: access.account?.id, record });
  async function action(
    request: () => Promise<void>,
    done: () => void,
    permitted = true,
  ) {
    if (lock.current || !access.account?.id || !permitted) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await request();
      done();
    } catch (error) {
      setError(errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className={compact ? "space-y-2" : "space-y-3"}>
      <div
        className={
          compact
            ? "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2"
            : "flex flex-wrap items-center gap-2"
        }
      >
        <button
          type="button"
          className={
            compact
              ? "inline-flex min-w-0 items-center gap-1.5 rounded-md py-1.5 text-left text-xs text-slate-500 transition hover:text-brand-navy focus-visible:outline-2 focus-visible:outline-brand-orange disabled:opacity-50"
              : `${secondary} !px-3 !py-2 text-xs`
          }
          disabled={busy}
          onClick={() => setReviews(true)}
          aria-label="View test ratings and reviews"
        >
          <FiStar
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500"
          />
          {current.rating_count
            ? `${Number(current.average_rating ?? 0).toFixed(1)} (${current.rating_count})`
            : "No ratings yet"}
        </button>
        <button
          type="button"
          aria-pressed={!!current.is_liked}
          title={
            own
              ? "You cannot like your own test"
              : !canReact
                ? "Complete this test to like it"
                : current.is_liked
                  ? "Unlike test"
                  : "Like test"
          }
          disabled={busy || (!canReact && !current.is_liked)}
          aria-label={current.is_liked ? "Unlike test" : "Like test"}
          className={
            compact
              ? `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-rose-400 disabled:cursor-not-allowed disabled:opacity-40 ${current.is_liked ? "text-rose-600" : "text-slate-500"}`
              : `${secondary} !px-3 !py-2 text-xs ${current.is_liked ? "!border-rose-200 !text-rose-600" : ""}`
          }
          onClick={() =>
            void action(
              () => setTestLiked(current.id, !current.is_liked),
              () => {
                const liked = !current.is_liked;
                update({
                  ...current,
                  is_liked: liked,
                  total_likes:
                    current.total_likes == null
                      ? undefined
                      : Math.max(
                          0,
                          (current.total_likes ?? 0) + (liked ? 1 : -1),
                        ),
                });
                notifySuccess(
                  liked ? "Test liked." : "Test unliked.",
                  `test-like-${current.id}`,
                );
              },
              canReact || !!current.is_liked,
            )
          }
        >
          <FiHeart
            aria-hidden="true"
            className={`h-4 w-4 ${current.is_liked ? "fill-current" : ""}`}
          />
          <span className={compact ? "sr-only" : undefined}>
            {current.is_liked ? "Liked" : "Like"}
          </span>
          {current.total_likes != null ? (
            compact ? (
              <span>{current.total_likes}</span>
            ) : (
              ` (${current.total_likes})`
            )
          ) : (
            ""
          )}
        </button>
        <button
          type="button"
          aria-pressed={!!current.is_saved}
          disabled={busy || !canSave}
          aria-label={
            current.is_saved ? "Remove from saved tests" : "Save test"
          }
          title={current.is_saved ? "Remove from saved tests" : "Save test"}
          className={
            compact
              ? `inline-flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-brand-orange disabled:cursor-not-allowed disabled:opacity-40 ${current.is_saved ? "text-brand-orange" : "text-slate-500"}`
              : `${secondary} !px-3 !py-2 text-xs ${current.is_saved ? "!border-orange-200 !text-brand-orange" : ""}`
          }
          onClick={() =>
            void action(
              () => setTestSaved(current.id, !current.is_saved),
              () => {
                update({ ...current, is_saved: !current.is_saved });
                notifySuccess(
                  current.is_saved
                    ? "Test removed from saved tests."
                    : "Test saved.",
                  `test-save-${current.id}`,
                );
              },
              !!canSave,
            )
          }
        >
          <FiBookmark
            aria-hidden="true"
            className={`h-4 w-4 ${current.is_saved ? "fill-current" : ""}`}
          />
          <span className={compact ? "sr-only" : undefined}>
            {current.is_saved ? "Saved" : "Save"}
          </span>
        </button>
        {(current.my_rating != null || canReact) && (
          <div
            className={
              compact
                ? "col-span-3 flex min-h-5 items-center text-xs"
                : "contents"
            }
          >
            {current.my_rating != null ? (
              <span className="text-xs text-slate-500">
                Your rating: {current.my_rating} / 5
              </span>
            ) : (
              canReact && (
                <button
                  type="button"
                  disabled={busy}
                  className={
                    compact
                      ? "rounded text-xs font-medium text-brand-orange underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand-orange disabled:opacity-50"
                      : `${secondary} !px-3 !py-2 text-xs`
                  }
                  onClick={() => {
                    setError("");
                    setRating(true);
                  }}
                >
                  Rate test
                </button>
              )
            )}
          </div>
        )}
      </div>
      {!rating && <ErrorNote message={error} />}
      {reviews && (
        <Reviews testId={current.id} onClose={() => setReviews(false)} />
      )}
      {rating && (
        <RatingForm
          busy={busy}
          error={error}
          onClose={() => {
            if (!busy) setRating(false);
          }}
          onSave={(stars, review) => {
            if (!canReact || current.my_rating != null) return;
            void action(
              async () => {
                await rateTest(current.id, stars, review);
                update({ ...current, my_rating: stars });
                // A confirmed one-time rating stays recorded even if refreshing totals fails.
                try {
                  const fresh = await getTestRecord("series", current.id);
                  update({ ...fresh, my_rating: stars });
                } catch {
                  /* Totals refresh next time the test loads. */
                }
              },
              () => {
                setRating(false);
                notifySuccess("Test rated.", `test-rating-${current.id}`);
              },
            );
          }}
        />
      )}
    </div>
  );
}
