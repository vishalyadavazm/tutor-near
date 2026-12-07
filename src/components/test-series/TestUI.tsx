"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { FiX } from "react-icons/fi";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  getTestPage,
  type TestKind,
  type TestListQuery,
  type TestRecords,
} from "@/services/test-series.service";
import type { TestPage } from "@/lib/test-series";

export const primary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-brand-orange px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
export const secondary =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50";
export const input =
  "mt-1.5 w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none placeholder:text-gray-400 focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/15";
export const card = "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm";
export function errorText(error: unknown): string {
  return axios.isAxiosError(error)
    ? getApiErrorMessage(error.response?.data) ||
        "The request failed. Please try again."
    : error instanceof Error
      ? error.message
      : "Something went wrong. Please try again.";
}

export function ErrorNote({ message }: { message: string }) {
  return message ? (
    <p
      role="alert"
      className="my-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700"
    >
      {message}
    </p>
  ) : null;
}
export function Flag({
  active,
  children,
}: {
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${active ? "bg-orange-50 text-orange-700" : "bg-gray-100 text-gray-500"}`}
    >
      {children}
    </span>
  );
}

export function TestModal({
  title,
  onClose,
  busy = false,
  children,
}: {
  title: string;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    close.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center bg-brand-navy/60 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white text-gray-900 shadow-2xl"
        onKeyDown={(event) => {
          if (event.key === "Escape" && !busy) {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
          if (event.key !== "Tab") return;
          const controls = Array.from(
            panel.current?.querySelectorAll<HTMLElement>(
              'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]:not(:disabled)',
            ) ?? [],
          ).filter((control) => control.getClientRects().length > 0);
          const first = controls[0];
          const last = controls.at(-1);
          if (!controls.length) {
            event.preventDefault();
            return;
          }
          if (!panel.current?.contains(document.activeElement)) {
            event.preventDefault();
            first?.focus();
          } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }}
      >
        <header className="flex items-center justify-between gap-4 bg-brand-navy px-5 py-4 text-white">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button
            ref={close}
            type="button"
            aria-label="Close dialog"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg bg-white/10 p-2 hover:bg-white/20 disabled:opacity-40"
          >
            <FiX className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {children}
        </div>
      </section>
    </div>,
    document.body,
  );
}

export function ConfirmDelete({
  title,
  description,
  onDelete,
  onClose,
}: {
  title: string;
  description: string;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  return (
    <TestModal title={title} onClose={onClose} busy={busy}>
      <p className="text-sm leading-6 text-gray-600">{description}</p>
      <ErrorNote message={error} />
      <div className="mt-5 flex justify-end gap-3">
        <button
          type="button"
          disabled={busy}
          className={secondary}
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          onClick={async () => {
            if (lock.current) return;
            lock.current = true;
            setBusy(true);
            setError("");
            try {
              await onDelete();
              onClose();
            } catch (error) {
              setError(errorText(error));
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          {busy ? "Deleting…" : "Delete"}
        </button>
      </div>
    </TestModal>
  );
}

export function Pagination({
  info,
  busy,
  onPage,
}: {
  info: TestPage<unknown>["info"];
  busy: boolean;
  onPage: (page: number) => void;
}) {
  return (
    <nav
      aria-label="List pages"
      className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm"
    >
      <button
        type="button"
        disabled={busy || info.page <= 1}
        onClick={() => onPage(info.page - 1)}
        className={`${secondary} py-2`}
      >
        Previous
      </button>
      <span className="text-xs text-gray-500">
        Page {info.page}
        {info.total_records !== undefined
          ? ` · ${info.total_records} total`
          : ""}
      </span>
      <button
        type="button"
        disabled={busy || !info.more_records}
        onClick={() => onPage(info.page + 1)}
        className={`${secondary} py-2`}
      >
        Next
      </button>
    </nav>
  );
}

export function useTestList<K extends TestKind>(
  kind: K,
  query: TestListQuery,
  enabled = true,
) {
  const key = JSON.stringify(query);
  const [revision, setRevision] = useState(0);
  const requestKey = `${kind}:${key}:${revision}`;
  const [result, setResult] = useState<{
    key: string;
    page: TestPage<TestRecords[K]> | null;
    error: string;
  } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      try {
        const page = await getTestPage(
          kind,
          JSON.parse(key),
          controller.signal,
        );
        if (!controller.signal.aborted)
          setResult({ key: requestKey, page, error: "" });
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({ key: requestKey, page: null, error: errorText(error) });
      }
    }
    void load();
    return () => controller.abort();
  }, [kind, key, requestKey, enabled]);
  const current = enabled && result?.key === requestKey ? result : null;
  return {
    data: current?.page?.data ?? [],
    info: current?.page?.info ?? {
      page: query.page ?? 1,
      per_page: 10,
      more_records: false,
    },
    loading: enabled && !current,
    error: current?.error ?? "",
    refresh: () => setRevision((value) => value + 1),
  };
}
