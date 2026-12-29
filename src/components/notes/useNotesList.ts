"use client";

import { useEffect, useState } from "react";
import { getNotePage, type NoteQuery } from "@/services/notes.service";
import type { NoteKind, NoteRecords } from "@/lib/notes";
import type { TestPage } from "@/lib/test-series";
import { usePermissions } from "@/components/test-series/PermissionsProvider";
import { errorText } from "@/components/test-series/TestUI";

export default function useNotesList<K extends NoteKind>(
  kind: K,
  query: NoteQuery,
  enabled = true,
) {
  const access = usePermissions();
  const [revision, setRevision] = useState(0);
  const queryKey = JSON.stringify(query);
  const key = `${kind}:${queryKey}:${revision}:${access.account?.id ?? ""}`;
  const [result, setResult] = useState<{
    key: string;
    data: TestPage<NoteRecords[K]> | null;
    error: string;
  } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    getNotePage(kind, JSON.parse(queryKey), controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setResult({ key, data: null, error: errorText(error) });
      });
    return () => controller.abort();
  }, [kind, key, queryKey, enabled]);
  const current = enabled && result?.key === key ? result : null;
  return {
    data: current?.data?.data ?? [],
    info: current?.data?.info ?? {
      page: query.page ?? 1,
      per_page: query.per_page ?? 10,
      more_records: false,
    },
    loading: enabled && !current,
    error: current?.error ?? "",
    refresh: () => setRevision((value) => value + 1),
  };
}
