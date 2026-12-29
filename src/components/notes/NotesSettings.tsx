"use client";

import { useEffect, useRef, useState } from "react";
import { getNoteSettings, saveNoteSettings } from "@/services/notes.service";
import {
  ModuleGate,
  usePermissions,
} from "@/components/test-series/PermissionsProvider";
import {
  card,
  ErrorNote,
  errorText,
  input,
  primary,
  secondary,
} from "@/components/test-series/TestUI";
import { notifySuccess } from "@/lib/notifications";

function Settings() {
  const access = usePermissions();
  const [extensions, setExtensions] = useState("");
  const [size, setSize] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      getNoteSettings(controller.signal)
        .then((data) => {
          if (!controller.signal.aborted) {
            setExtensions(data.allowed_extensions.join(", "));
            setSize(String(data.max_file_size_mb));
          }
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
  }, [revision]);
  return (
    <section className={`${card} max-w-2xl`}>
      <h1 className="text-2xl font-bold text-brand-navy">
        Notes upload settings
      </h1>
      <p className="mt-2 text-sm leading-7 text-gray-500">
        Choose allowed file formats and size limits. PDF is recommended for
        online reading. Other formats may require downloading to a compatible
        application.
      </p>
      <ErrorNote message={error} />
      {error && (
        <button
          className={secondary}
          type="button"
          onClick={() => setRevision((value) => value + 1)}
        >
          Reload settings
        </button>
      )}
      {loading ? (
        <p role="status" className="py-6 text-sm text-gray-500">
          Loading settings...
        </p>
      ) : (
        <form
          className="mt-5 space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (lock.current || !access.account?.is_admin) return;
            lock.current = true;
            setBusy(true);
            setError("");
            try {
              await saveNoteSettings({
                allowed_extensions: [
                  ...new Set(
                    extensions
                      .split(",")
                      .map((value) =>
                        value.trim().toLowerCase().replace(/^\./, ""),
                      ),
                  ),
                ],
                max_file_size_mb: Number(size),
              });
              notifySuccess("Notes settings saved.", "notes-settings-save");
            } catch (error) {
              setError(errorText(error));
            } finally {
              lock.current = false;
              setBusy(false);
            }
          }}
        >
          <fieldset disabled={busy} className="space-y-4">
            <label className="block text-sm font-medium text-brand-navy">
              Allowed file extensions
              <input
                value={extensions}
                onChange={(event) => setExtensions(event.target.value)}
                required
                className={input}
                placeholder="pdf, docx"
              />
            </label>
            <p className="text-xs text-gray-500">
              Separate extensions with commas. Scriptable and executable formats
              are never allowed.
            </p>
            <label className="block text-sm font-medium text-brand-navy">
              Maximum file size (MB)
              <input
                value={size}
                onChange={(event) => setSize(event.target.value)}
                type="number"
                min={1}
                max={100}
                step={1}
                required
                className={input}
              />
            </label>
            <button type="submit" className={primary} disabled={busy}>
              {busy ? "Saving..." : "Save settings"}
            </button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
export default function NotesSettings() {
  return (
    <ModuleGate adminOnly>
      <Settings />
    </ModuleGate>
  );
}
