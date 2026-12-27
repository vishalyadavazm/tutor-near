"use client";

import { useEffect, useRef, useState } from "react";
import { noteExtension, type StudyNote } from "@/lib/notes";
import { getNoteFile } from "@/services/notes.service";
import {
  ErrorNote,
  errorText,
  secondary,
} from "@/components/test-series/TestUI";
import PdfReader from "./PdfReader";

export default function NoteReader({ note }: { note: StudyNote }) {
  const [result, setResult] = useState<{
    key: string;
    file: Blob | null;
    error: string;
  } | null>(null);
  const [revision, setRevision] = useState(0);
  const extension = noteExtension(note.file_name);
  const supported = ["pdf", "png", "jpg", "jpeg", "webp", "txt"].includes(
    extension,
  );
  const key = `${note.id}:${note.file_name}:${revision}`;
  const current = result?.key === key ? result : null;
  useEffect(() => {
    if (!supported) return;
    const controller = new AbortController();
    getNoteFile(note.id, "view", controller.signal)
      .then((file) => {
        if (!controller.signal.aborted) setResult({ key, file, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setResult({ key, file: null, error: errorText(error) });
      });
    return () => controller.abort();
  }, [note.id, key, supported]);
  if (!supported)
    return (
      <p className="rounded-xl border border-gray-200 bg-white p-6 text-sm leading-7 text-gray-500">
        This file format cannot be previewed here.{" "}
        {note.can_download
          ? "Use Download to open it in a compatible application."
          : "Ask the teacher to share a PDF version for online reading."}
      </p>
    );
  if (current?.error)
    return (
      <div>
        <ErrorNote message={current.error} />
        <button
          className={secondary}
          type="button"
          onClick={() => setRevision((value) => value + 1)}
        >
          Retry viewer
        </button>
      </div>
    );
  if (!current?.file)
    return (
      <p role="status" className="py-8 text-sm text-gray-500">
        Opening note...
      </p>
    );
  return extension === "pdf" ? (
    <PdfReader file={current.file} />
  ) : (
    <FilePreview
      file={current.file}
      text={extension === "txt"}
      title={note.title}
    />
  );
}
function FilePreview({
  file,
  text,
  title,
}: {
  file: Blob;
  text: boolean;
  title: string;
}) {
  const [preview, setPreview] = useState("");
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    let live = true;
    if (text) {
      void file.text().then((value) => {
        if (live) setPreview(value);
      });
      return () => {
        live = false;
      };
    }
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file, text]);
  return text ? (
    <pre className="whitespace-pre-wrap break-words rounded-xl border border-gray-200 bg-white p-6 text-sm leading-7 text-gray-700">
      {preview}
    </pre>
  ) : (
    <div className="rounded-xl border border-gray-200 bg-slate-50 p-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- Authenticated temporary blob, not an optimizable public image. */}
      <img ref={image} alt={title} className="mx-auto max-w-full" />
    </div>
  );
}
