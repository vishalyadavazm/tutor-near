"use client";

import Select from "@/components/ui/Select";

import { useEffect, useState } from "react";
import Link from "next/link";
import BackLink from "@/components/common/BackLink";
import AccountActions from "@/components/common/AccountActions";
import JobPostListItem from "@/components/student/JobPostListItem";
import JobPostDetailsModal from "@/components/student/JobPostDetailsModal";
import StudentJobPostCreator from "@/components/student/StudentJobPostCreator";
import studentService, { StudentPost } from "@/services/student.service";

export default function StudentPostsPage() {
  const [posts, setPosts] = useState<StudentPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [moreRecords, setMoreRecords] = useState(false);
  const [totalRecords, setTotalRecords] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<"recent" | "oldest">("recent");
  const [selectedPost, setSelectedPost] = useState<StudentPost | null>(null);
  const hasMorePosts = totalRecords === null ? moreRecords : posts.length < totalRecords;

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setLoading(true);
      setError(null);
      setLoadMoreError(null);
      try {
        const sort = sortOrder === "recent" ? "-created_t" : "created_t";
        const result = await studentService.getPostsPage(1, 10, sort);
        if (!cancelled) {
          setPosts(result.posts);
          setCurrentPage(result.page);
          setMoreRecords(result.moreRecords);
          setTotalRecords(result.totalRecords);
        }
      } catch {
        if (!cancelled) setError("Couldn't load job posts. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [retryCount, sortOrder]);

  async function loadMorePosts() {
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const sort = sortOrder === "recent" ? "-created_t" : "created_t";
      const result = await studentService.getPostsPage(currentPage + 1, 10, sort);
      setPosts((currentPosts) => [...currentPosts, ...result.posts]);
      setCurrentPage(result.page);
      setMoreRecords(result.moreRecords);
      setTotalRecords(result.totalRecords);
    } catch {
      setLoadMoreError("Couldn't load more job posts. Please try again.");
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F9FC] text-[#111827]">
      <header className="sticky top-0 z-10 border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-4 px-3 sm:px-5">
          <Link href="/student" className="flex items-center gap-2 shrink-0">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#15213D] shadow-sm">
              <svg className="h-4 w-4" fill="white" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3zM5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82z" />
              </svg>
            </span>
            <span className="flex min-w-[74px] flex-col leading-tight">
              <span className="text-sm font-semibold">
                <span className="text-[#15213D]">Tutor</span>
                <span className="text-[#E8621A]">Near</span>
              </span>
              <span className="text-[9px] font-medium uppercase tracking-[0.08em] text-gray-400">
                Verified tutors
              </span>
            </span>
          </Link>
          <AccountActions className="ml-auto" />
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] px-4 pt-3 sm:px-5">
        <BackLink href="/student">Dashboard</BackLink>
      </div>

      <div className="mx-auto max-w-[1120px] px-4 py-5 sm:px-6 sm:py-7">
        <section className="mb-5 rounded-xl border border-[#E4E9F0] bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#E8621A]">
                Student opportunities
              </p>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-[#111827]">Job posts</h1>
              <p className="mt-1 text-xs text-gray-500">
                Browse tutoring requests from students and find your next opportunity.
              </p>
            </div>
            {!loading && !error && (
              <span className="mt-1 rounded-full bg-[#F2F5F9] px-3 py-1 text-[11px] font-medium text-gray-600">
                {totalRecords ?? posts.length} {totalRecords === null ? "loaded " : ""}post{(totalRecords ?? posts.length) === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
            <StudentJobPostCreator onCreated={() => setRetryCount((count) => count + 1)} />
            <label className="flex items-center gap-2 text-[11px] text-gray-500">
              Sort by:
              <Select
                aria-label="Sort job posts"
                value={sortOrder}
                onValueChange={(value) => setSortOrder(value as "recent" | "oldest")}
                options={[{ value: "recent", label: "Most Recent" }, { value: "oldest", label: "Oldest" }]}
                compact
              />
            </label>
          </div>
        </section>

        {loading ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-32 animate-shimmer rounded-xl"
              />
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{error}</span>
            <button
              onClick={() => setRetryCount((count) => count + 1)}
              className="font-semibold underline underline-offset-2"
            >
              Retry
            </button>
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500">
            No job posts yet.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {posts.map((post) => (
              <JobPostListItem
                key={post.id}
                post={post}
                onClick={() => setSelectedPost(post)}
              />
            ))}
          </div>
        )}
        {!loading && !error && hasMorePosts && (
          <div className="mt-5 flex flex-col items-center gap-3 border-t border-gray-200 pt-4 sm:flex-row sm:justify-between">
            <p className="text-[11px] text-gray-500">
              Showing {posts.length ? `1–${posts.length}` : "0"}{totalRecords === null ? "" : ` of ${totalRecords}`} requests
            </p>
            {loadMoreError && (
              <p role="alert" className="text-sm text-red-600">
                {loadMoreError}
              </p>
            )}
            <button
              type="button"
              onClick={loadMorePosts}
              disabled={loadingMore}
              className="rounded-lg bg-[#15213D] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#243557] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loadingMore
                ? "Loading…"
                : loadMoreError
                  ? "Retry"
                  : "Load more requests"}
            </button>
          </div>
        )}
        {!loading && !error && !hasMorePosts && posts.length > 0 && (
          <p className="mt-5 border-t border-gray-200 pt-4 text-[11px] text-gray-500">
            Showing {posts.length ? `1–${posts.length}` : "0"}{totalRecords === null ? "" : ` of ${totalRecords}`} requests
          </p>
        )}
      </div>
      {selectedPost && (
        <JobPostDetailsModal post={selectedPost} onClose={() => setSelectedPost(null)} />
      )}
    </main>
  );
}
