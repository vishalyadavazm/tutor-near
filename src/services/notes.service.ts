import api from "@/lib/axios";
import { API } from "@/constants/api";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  validateNoteSettings,
  type NoteKind,
  type NoteRecords,
  type NoteSettings,
  type StudyNote,
} from "@/lib/notes";
import type { TestPage } from "@/lib/test-series";

const endpoints = {
  categories: API.NOTE_CATEGORIES,
  "sub-categories": API.NOTE_SUB_CATEGORIES,
  notes: API.NOTES,
};
export interface NoteQuery {
  page?: number;
  per_page?: number;
  sort?: string;
  filter?: string;
}
export function noteId(value: number): number {
  if (!Number.isSafeInteger(value) || value < 1)
    throw new Error("Invalid note or record ID.");
  return value;
}
export async function getNotePage<K extends NoteKind>(
  kind: K,
  query: NoteQuery = {},
  signal?: AbortSignal,
): Promise<TestPage<NoteRecords[K]>> {
  const response = await api.get<TestPage<NoteRecords[K]>>(endpoints[kind], {
    params: {
      page: 1,
      per_page: 10,
      sort: kind === "notes" ? "-id" : "order,name,id",
      ...query,
    },
    signal,
  });
  if (!Array.isArray(response.data.data) || !response.data.info)
    throw new Error("Unexpected notes list response.");
  return response.data;
}
export async function getNote(
  id: number,
  signal?: AbortSignal,
): Promise<StudyNote> {
  const response = await api.get<{ data: StudyNote }>(
    `${API.NOTES}/${noteId(id)}`,
    { signal },
  );
  if (
    !response.data.data ||
    response.data.data.id !== id ||
    !response.data.data.sub_category ||
    typeof response.data.data.can_download !== "boolean"
  )
    throw new Error("Unexpected note response.");
  return response.data.data;
}
export async function getNoteChoices<K extends "categories" | "sub-categories">(
  kind: K,
  signal?: AbortSignal,
): Promise<NoteRecords[K][]> {
  const result: NoteRecords[K][] = [];
  const seen = new Set<number>();
  for (let page = 1; page <= 100; page += 1) {
    signal?.throwIfAborted();
    const response = await getNotePage(
      kind,
      { page, per_page: 100, filter: "is_active:eq:true" },
      signal,
    );
    signal?.throwIfAborted();
    if (response.info.page !== undefined && response.info.page !== page)
      throw new Error("The notes options API returned the wrong page. Loading stopped.");
    if (!response.data.length) return result;
    const fresh = response.data.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    if (!fresh.length)
      throw new Error("The notes options API repeated a page. Loading stopped.");
    result.push(...fresh.filter((item) => item.is_active));
    const total = response.info.total_records;
    if (
      response.info.more_records !== true ||
      (typeof total === "number" && Number.isSafeInteger(total) && total >= 0 && seen.size >= total)
    ) return result;
  }
  throw new Error("Too many notes option pages were returned. Loading stopped.");
}
export async function saveNoteRecord(
  kind: NoteKind,
  payload: object | FormData,
  id?: number,
): Promise<void> {
  const config =
    payload instanceof FormData
      ? { headers: { "Content-Type": undefined }, timeout: 120000 }
      : undefined;
  if (id !== undefined)
    await api.patch(`${endpoints[kind]}/${noteId(id)}`, payload, config);
  else await api.post(endpoints[kind], payload, config);
}
export async function deleteNoteRecord(
  kind: NoteKind,
  id: number,
): Promise<void> {
  await api.delete(`${endpoints[kind]}/${noteId(id)}`);
}
export async function getNoteSettings(
  signal?: AbortSignal,
): Promise<NoteSettings> {
  const response = await api.get<{ data: NoteSettings }>(API.NOTE_SETTINGS, {
    signal,
  });
  const data = response.data.data;
  if (!data || validateNoteSettings(data))
    throw new Error("Unable to load valid note upload settings.");
  return data;
}
export async function saveNoteSettings(payload: NoteSettings): Promise<void> {
  const error = validateNoteSettings(payload);
  if (error) throw new Error(error);
  await api.patch(API.NOTE_SETTINGS, {
    allowed_extensions: [...new Set(payload.allowed_extensions)],
    max_file_size_mb: payload.max_file_size_mb,
  });
}
/** Always use authenticated API routes, never arbitrary URLs from metadata. */
export async function getNoteFile(
  id: number,
  action: "view" | "download",
  signal?: AbortSignal,
): Promise<Blob> {
  try {
    const response = await api.get<Blob>(
      `${API.NOTES}/${noteId(id)}/${action}`,
      {
        responseType: "blob",
        signal,
        timeout: 120000,
        headers: { Accept: "*/*" },
      },
    );
    return response.data;
  } catch (error) {
    const data = (error as { response?: { data?: unknown } }).response?.data;
    if (data instanceof Blob) {
      let message = "";
      try {
        message = getApiErrorMessage(JSON.parse(await data.text())) ?? "";
      } catch {
        /* Use a generic message for non-JSON errors. */
      }
      throw new Error(
        message || "Unable to open this note file. Please try again.",
      );
    }
    throw error;
  }
}
export async function downloadNote(
  id: number,
  signal?: AbortSignal,
): Promise<{ file: Blob; name: string }> {
  const current = await getNote(id, signal);
  if (!current.can_download)
    throw new Error(
      "Download is not allowed for this note. You can only view it.",
    );
  return {
    file: await getNoteFile(id, "download", signal),
    name: current.file_name,
  };
}
