"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { canManageNote, noteSize, type StudyNote } from "@/lib/notes";
import { downloadNote, getNote } from "@/services/notes.service";
import {
  ModuleGate,
  usePermissions,
} from "@/components/test-series/PermissionsProvider";
import {
  card,
  ErrorNote,
  errorText,
  Flag,
  primary,
  secondary,
} from "@/components/test-series/TestUI";
import TestCreator from "@/components/test-series/TestCreator";
import NoteForm from "./NoteForm";
import NoteReader from "./NoteReader";

function Detail({ id }: { id: number }) {
  const access = usePermissions();
  const [note, setNote] = useState<StudyNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const lock = useRef(false);
  const downloadController = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      getNote(id, controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) setNote(data);
        })
        .catch((error) => {
          if (!controller.signal.aborted) setError(errorText(error));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }
    void load();
    return () => controller.abort();
  }, [id, revision]);
  useEffect(() => () => downloadController.current?.abort(), []);
  if (loading)
    return (
      <p role="status" className="py-8 text-sm text-gray-500">
        Loading note...
      </p>
    );
  if (error || !note)
    return (
      <div>
        <ErrorNote message={error || "Note not found."} />
        <button
          className={secondary}
          onClick={() => setRevision((value) => value + 1)}
          type="button"
        >
          Try again
        </button>
      </div>
    );
  return (
    <>
      <Link
        href="/notes"
        className="mb-4 inline-flex text-sm text-gray-500 hover:text-brand-orange"
      >
        ← Back to study notes
      </Link>
      <header className={`${card} mb-5`}>
        <p className="mb-2 text-xs font-medium text-brand-orange">
          {note.category.name} / {note.sub_category.name}
        </p>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-bold text-brand-navy">
              {note.title}
            </h1>
            <TestCreator
              profileTab="notes"
              creator={note.created_by}
              className="mt-2"
            />
            <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-gray-500">
              {note.description}
            </p>
            <p className="mt-3 break-all text-xs text-gray-400">
              {note.file_name} · {noteSize(note.file_size)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!note.is_published && <Flag>Draft</Flag>}
            {!note.is_active && <Flag>Inactive</Flag>}
            {canManageNote(access.account, "notes", "update", note) && (
              <button
                type="button"
                className={secondary}
                onClick={() => setEditing(true)}
              >
                Edit note
              </button>
            )}
            {note.can_download && (
              <button
                type="button"
                className={primary}
                disabled={downloading}
                onClick={async () => {
                  if (lock.current || !note.can_download) return;
                  lock.current = true;
                  setDownloading(true);
                  setDownloadError("");
                  const controller = new AbortController();
                  downloadController.current = controller;
                  try {
                    const result = await downloadNote(
                      note.id,
                      controller.signal,
                    );
                    if (controller.signal.aborted) return;
                    const url = URL.createObjectURL(result.file);
                    const anchor = document.createElement("a");
                    anchor.href = url;
                    anchor.download =
                      result.name.replace(/[\\/]/g, "_") || "note";
                    anchor.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  } catch (error) {
                    if (!controller.signal.aborted)
                      setDownloadError(errorText(error));
                  } finally {
                    lock.current = false;
                    if (!controller.signal.aborted) setDownloading(false);
                  }
                }}
              >
                {downloading ? "Downloading..." : "Download"}
              </button>
            )}
          </div>
        </div>
        {!note.can_download && (
          <p className="mt-4 rounded-lg bg-orange-50 px-3 py-2 text-xs text-orange-800">
            View only. The teacher has not enabled downloads for this note.
          </p>
        )}
        <ErrorNote message={downloadError} />
      </header>
      <NoteReader key={`${note.id}:${revision}`} note={note} />
      {editing && (
        <NoteForm
          record={note}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setRevision((value) => value + 1);
          }}
        />
      )}
    </>
  );
}
export default function NoteDetail({ id }: { id: number }) {
  const access = usePermissions();
  return (
    <ModuleGate module="notes" action="read">
      <Detail key={`${id}:${access.account?.id ?? ""}`} id={id} />
    </ModuleGate>
  );
}
