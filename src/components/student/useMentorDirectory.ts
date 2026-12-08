"use client";

import { useEffect, useRef, useState } from "react";
import mentorService, {
  type MentorDirectoryEntry,
} from "@/services/mentor.service";
import {
  buildMentorDirectoryParams,
  type MentorDirectoryFilters,
} from "@/lib/mentor-directory";

interface DirectoryResponse {
  key: string;
  profiles: MentorDirectoryEntry[];
  moreRecords: boolean;
  totalRecords: number | null;
  perPage: number;
  error: string | null;
}

export default function useMentorDirectory(filters: MentorDirectoryFilters) {
  const filterKey = JSON.stringify(filters);
  const [navigation, setNavigation] = useState({ filterKey, page: 1 });
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<DirectoryResponse | null>(null);
  const [likingIds, setLikingIds] = useState<number[]>([]);
  const [likeError, setLikeError] = useState<string | null>(null);
  const pendingLikes = useRef(new Set<number>());
  if (navigation.filterKey !== filterKey) {
    setNavigation({ filterKey, page: 1 });
  }
  // Every change starts on page one, without issuing a request for the old page.
  const page = navigation.filterKey === filterKey ? navigation.page : 1;
  const requestKey = JSON.stringify([filterKey, page, revision]);

  useEffect(() => {
    const controller = new AbortController();
    // Wait 500 ms after typing stops and cancel requests superseded by newer filters.
    const timer = window.setTimeout(async () => {
      try {
        const params = buildMentorDirectoryParams(JSON.parse(filterKey), page);
        const result = await mentorService.getDirectoryPage(
          params,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setResponse({
            key: requestKey,
            profiles: result.profiles,
            moreRecords: result.moreRecords,
            totalRecords: result.totalRecords,
            perPage: result.perPage,
            error: null,
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResponse({
            key: requestKey,
            profiles: [],
            moreRecords: false,
            totalRecords: null,
            perPage: 12,
            error:
              error instanceof Error
                ? error.message
                : "Couldn't load tutors. Please try again.",
          });
        }
      }
    }, 500);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filterKey, page, requestKey]);

  const current = response?.key === requestKey ? response : null;

  async function toggleLike(id: number, isLiked: boolean): Promise<boolean> {
    if (pendingLikes.current.has(id)) return false;
    pendingLikes.current.add(id);
    setLikingIds((ids) => [...ids, id]);
    setLikeError(null);
    try {
      await mentorService.toggleLike(id, isLiked);
      const liked = !isLiked;
      setResponse((previous) => {
        if (
          !previous ||
          !previous.profiles.some((profile) => profile.id === id)
        )
          return previous;
        return {
          ...previous,
          profiles: previous.profiles.map((profile) =>
            profile.id === id
              ? {
                  ...profile,
                  is_liked: liked,
                  total_likes: Math.max(
                    0,
                    profile.total_likes +
                      (profile.is_liked === liked ? 0 : liked ? 1 : -1),
                  ),
                }
              : profile,
          ),
        };
      });
      return true;
    } catch {
      setLikeError("Couldn't update like. Please try again.");
      return false;
    } finally {
      pendingLikes.current.delete(id);
      setLikingIds((ids) => ids.filter((pendingId) => pendingId !== id));
    }
  }

  return {
    profiles: current?.profiles ?? [],
    loading: current === null,
    error: current?.error ?? null,
    moreRecords: current?.moreRecords ?? false,
    totalRecords: current?.totalRecords ?? null,
    perPage: current?.perPage ?? 12,
    page,
    setPage: (nextPage: number) =>
      setNavigation({ filterKey, page: Math.max(1, nextPage) }),
    refresh: () => setRevision((value) => value + 1),
    toggleLike,
    likingIds,
    likeError,
  };
}
