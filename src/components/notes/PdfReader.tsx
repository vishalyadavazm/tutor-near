"use client";

import { useEffect, useRef, useState } from "react";
import type {
  PDFDocumentProxy,
  PDFDocumentLoadingTask,
  RenderTask,
} from "pdfjs-dist";
import {
  ErrorNote,
  errorText,
  secondary,
} from "@/components/test-series/TestUI";

export default function PdfReader({ file }: { file: Blob }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(800);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const task = useRef<RenderTask | null>(null);
  useEffect(() => {
    const target = container.current;
    if (!target) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(240, entry.contentRect.width)),
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let live = true;
    let loading: PDFDocumentLoadingTask | undefined;
    async function load() {
      setError("");
      setPdf(null);
      setPage(1);
      try {
        const engine = await import("pdfjs-dist");
        if (!live) return;
        engine.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        const data = new Uint8Array(await file.arrayBuffer());
        if (!live) return;
        loading = engine.getDocument({ data });
        const document = await loading.promise;
        if (live) setPdf(document);
      } catch (error) {
        if (live) setError(errorText(error));
      }
    }
    void load();
    return () => {
      live = false;
      task.current?.cancel();
      void loading?.destroy().catch(() => {});
    };
  }, [file]);
  useEffect(() => {
    if (!pdf) return;
    let live = true;
    let running: RenderTask | null = null;
    async function render() {
      setRendering(true);
      setError("");
      setText("");
      try {
        const previous = task.current;
        previous?.cancel();
        await previous?.promise.catch(() => {});
        if (!live) return;
        const source = await pdf!.getPage(page);
        if (!live || !canvas.current) return;
        const initial = source.getViewport({ scale: 1 });
        const scale =
          (Math.min(1200, Math.max(200, width - 32)) / initial.width) * zoom;
        const viewport = source.getViewport({ scale });
        const density = Math.min(
          window.devicePixelRatio || 1,
          2,
          12000 / viewport.height,
        );
        const target = canvas.current;
        target.width = Math.floor(viewport.width * density);
        target.height = Math.floor(viewport.height * density);
        target.style.width = `${Math.floor(viewport.width)}px`;
        target.style.height = `${Math.floor(viewport.height)}px`;
        running = source.render({
          canvas: target,
          viewport,
          transform: [density, 0, 0, density, 0, 0],
        });
        task.current = running;
        await running.promise;
        const content = await source.getTextContent();
        if (live)
          setText(
            content.items
              .map((item) => ("str" in item ? item.str : ""))
              .join(" "),
          );
      } catch (error) {
        if (live && (error as Error).name !== "RenderingCancelledException")
          setError(errorText(error));
      } finally {
        if (live) setRendering(false);
      }
    }
    void render();
    return () => {
      live = false;
      running?.cancel();
    };
  }, [pdf, page, width, zoom]);
  return (
    <div
      ref={container}
      className="overflow-hidden rounded-xl border border-gray-200 bg-slate-100"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={secondary}
            disabled={!pdf || page <= 1}
            onClick={() => setPage((value) => value - 1)}
          >
            Previous
          </button>
          <label className="flex items-center gap-2 text-xs text-gray-500">
            Page
            <input
              type="number"
              aria-label="PDF page"
              min={1}
              max={pdf?.numPages ?? 1}
              value={page}
              disabled={!pdf}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (
                  Number.isInteger(next) &&
                  next > 0 &&
                  next <= (pdf?.numPages ?? 1)
                )
                  setPage(next);
              }}
              className="w-16 rounded-lg border border-gray-200 px-2 py-2 text-brand-navy"
            />
            of {pdf?.numPages ?? "..."}
          </label>
          <button
            type="button"
            className={secondary}
            disabled={!pdf || page >= pdf.numPages}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Zoom out"
            className={secondary}
            disabled={zoom <= 0.75}
            onClick={() => setZoom((value) => Math.max(0.75, value - 0.25))}
          >
            −
          </button>
          <span className="text-xs text-gray-500">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            className={secondary}
            disabled={zoom >= 2}
            onClick={() => setZoom((value) => Math.min(2, value + 0.25))}
          >
            +
          </button>
        </div>
      </div>
      <ErrorNote message={error} />
      {(!pdf || rendering) && !error && (
        <p role="status" className="px-4 py-3 text-sm text-gray-500">
          Rendering page...
        </p>
      )}
      <div className="overflow-auto p-4">
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Page ${page} of this note`}
          className="mx-auto bg-white shadow-sm"
        />
        <p className="sr-only">{text}</p>
      </div>
    </div>
  );
}
