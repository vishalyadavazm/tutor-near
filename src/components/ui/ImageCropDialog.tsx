"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FiMinus, FiPlus, FiRotateCcw, FiX } from "react-icons/fi";
import { exportCroppedImage, imageCropRect, PROFILE_IMAGE_SETTINGS, type ProfileImageTarget } from "@/lib/image-crop";

export default function ImageCropDialog({ file, target, onApply, onCancel }: {
  file: File;
  target: ProfileImageTarget;
  onApply: (file: File) => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const dialog = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; panX: number; panY: number } | null>(null);
  const lock = useRef(false);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const settings = PROFILE_IMAGE_SETTINGS[target];

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const source = URL.createObjectURL(file);
    const photo = new Image();
    let canceled = false;
    photo.onload = () => {
      if (canceled) return;
      image.current = photo;
      setReady(true);
    };
    photo.onerror = () => { if (!canceled) setError("This image could not be opened. Please choose another file."); };
    photo.src = source;
    return () => { canceled = true; URL.revokeObjectURL(source); };
  }, [file]);

  useEffect(() => {
    if (!ready || !image.current || !canvas.current) return;
    const context = canvas.current.getContext("2d");
    if (!context) return;
    const photo = image.current;
    const rect = imageCropRect(photo.naturalWidth, photo.naturalHeight, settings.width / settings.height, zoom, pan.x, pan.y);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, settings.width, settings.height);
    context.drawImage(photo, rect.x, rect.y, rect.width, rect.height, 0, 0, settings.width, settings.height);
  }, [ready, zoom, pan, settings]);

  async function apply() {
    if (!canvas.current || !ready || lock.current) return;
    lock.current = true;
    setSaving(true);
    setError("");
    try { onApply(await exportCroppedImage(canvas.current, target)); }
    catch (error) { setError(error instanceof Error ? error.message : "Unable to crop this image."); }
    finally { lock.current = false; setSaving(false); }
  }

  function reset() { setZoom(1); setPan({ x: 0, y: 0 }); }
  const controlClass = "flex h-9 w-9 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-orange-50 hover:text-brand-orange disabled:opacity-40";

  return createPortal(
    <div className="fixed inset-0 z-[1200] flex items-center justify-center overflow-y-auto bg-brand-navy/60 p-4 backdrop-blur-sm" onClick={(event) => { if (event.target === event.currentTarget && !saving) onCancel(); }}>
      <section
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(event) => {
          if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); if (!saving) onCancel(); }
          if (event.key === "Tab") {
            const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), canvas[tabindex="0"]') || []);
            const first = controls[0]; const last = controls.at(-1);
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
          }
        }}
        className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-xl overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><h2 id={titleId} className="text-lg font-semibold text-brand-navy">{settings.title}</h2><p className="mt-1 text-sm text-gray-500">Drag to reposition. Zoom to get the right fit.</p></div>
          <button ref={closeButton} type="button" aria-label="Cancel image adjustment" disabled={saving} onClick={onCancel} className={controlClass}><FiX /></button>
        </div>
        <div className={`mx-auto overflow-hidden rounded-xl border border-gray-200 bg-gray-100 ${target === "photo" ? "max-w-80" : "w-full"}`}>
          <canvas
            ref={canvas}
            width={settings.width}
            height={settings.height}
            tabIndex={ready && !saving ? 0 : -1}
            aria-label="Image crop preview. Use arrow keys to adjust the position."
            style={{ aspectRatio: `${settings.width} / ${settings.height}` }}
            className="block w-full touch-none cursor-grab outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-orange active:cursor-grabbing"
            onPointerDown={(event) => {
              if (!ready || saving) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
            }}
            onPointerMove={(event) => {
              const start = drag.current; const photo = image.current;
              if (!start || start.id !== event.pointerId || !photo || saving) return;
              const rect = imageCropRect(photo.naturalWidth, photo.naturalHeight, settings.width / settings.height, zoom, 0, 0);
              const bounds = event.currentTarget.getBoundingClientRect();
              const overflowX = (photo.naturalWidth / rect.width - 1) * bounds.width / 2;
              const overflowY = (photo.naturalHeight / rect.height - 1) * bounds.height / 2;
              const clamp = (value: number) => Math.max(-1, Math.min(1, value));
              setPan({ x: overflowX > 0 ? clamp(start.panX + (event.clientX - start.x) / overflowX) : 0, y: overflowY > 0 ? clamp(start.panY + (event.clientY - start.y) / overflowY) : 0 });
            }}
            onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}
            onLostPointerCapture={() => { drag.current = null; }}
            onKeyDown={(event) => {
              const directions: Record<string, { x: number; y: number }> = { ArrowLeft: { x: -0.05, y: 0 }, ArrowRight: { x: 0.05, y: 0 }, ArrowUp: { x: 0, y: -0.05 }, ArrowDown: { x: 0, y: 0.05 } };
              const direction = directions[event.key];
              if (!direction || saving) return;
              event.preventDefault();
              setPan((current) => ({ x: Math.max(-1, Math.min(1, current.x + direction.x)), y: Math.max(-1, Math.min(1, current.y + direction.y)) }));
            }}
          />
        </div>
        {!ready && !error && <p role="status" className="mt-3 text-sm text-gray-500">Loading image…</p>}
        <fieldset disabled={!ready || saving} className="mt-5 space-y-3">
          <label className="block text-xs font-medium text-gray-700">Zoom
            <span className="mt-2 flex items-center gap-3"><FiMinus aria-hidden="true" /><input type="range" min="1" max="3" step="0.01" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} className="w-full accent-brand-orange" /><FiPlus aria-hidden="true" /></span>
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="text-xs font-medium text-gray-700">Horizontal position<input type="range" min="-1" max="1" step="0.01" value={pan.x} onChange={(event) => setPan((current) => ({ ...current, x: Number(event.target.value) }))} className="mt-2 block w-full accent-brand-orange" /></label>
            <label className="text-xs font-medium text-gray-700">Vertical position<input type="range" min="-1" max="1" step="0.01" value={pan.y} onChange={(event) => setPan((current) => ({ ...current, y: Number(event.target.value) }))} className="mt-2 block w-full accent-brand-orange" /></label>
          </div>
          <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-orange"><FiRotateCcw />Reset</button>
        </fieldset>
        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
        <div className="mt-5 flex justify-end gap-3 border-t border-gray-100 pt-4">
          <button type="button" disabled={saving} onClick={onCancel} className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-600 disabled:opacity-50">Cancel</button>
          <button type="button" disabled={!ready || saving} onClick={() => void apply()} className="rounded-lg bg-brand-orange px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Preparing…" : "Apply image"}</button>
        </div>
      </section>
    </div>, document.body,
  );
}
