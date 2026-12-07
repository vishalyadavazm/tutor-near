"use client";

import { useEffect, useRef, useState } from "react";
import Select from "@/components/ui/Select";
import BackLink from "@/components/common/BackLink";
import {
  getPermissionMatrix,
  getPermissionModules,
  savePermissionMatrix,
  updatePermissionModule,
  type MatrixRow,
  type PermissionModule,
} from "@/services/permission.service";
import type { PermissionRole } from "@/lib/test-series";
import { notifySuccess } from "@/lib/notifications";
import { ModuleGate } from "./PermissionsProvider";
import {
  ErrorNote,
  card,
  errorText,
  input,
  primary,
  secondary,
} from "./TestUI";

const roles: PermissionRole[] = ["Teacher", "Staff", "Student", "Parent"];
const actions = ["can_create", "can_read", "can_update", "can_delete"] as const;

function ModuleEditor({
  module,
  onSaved,
}: {
  module: PermissionModule;
  onSaved: () => void;
}) {
  const [name, setName] = useState(module.name);
  const [active, setActive] = useState(module.is_active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  return (
    <form
      className={card}
      onSubmit={async (event) => {
        event.preventDefault();
        if (lock.current || !name.trim()) return;
        lock.current = true;
        setBusy(true);
        setError("");
        try {
          await updatePermissionModule(module.id, {
            name: name.trim(),
            is_active: active,
          });
          notifySuccess("Module updated.", "permission-module");
          onSaved();
        } catch (error) {
          setError(errorText(error));
        } finally {
          lock.current = false;
          setBusy(false);
        }
      }}
    >
      <p className="mb-3 text-xs text-gray-500">{module.code}</p>
      <fieldset disabled={busy} className="space-y-3">
        <label className="block text-sm font-medium text-brand-navy">
          Module name
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            className={input}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="accent-brand-orange"
          />
          Active for granted roles
        </label>
        <p className="text-xs leading-5 text-gray-500">
          An inactive module is accessible only to Admin.
        </p>
        <button type="submit" className={secondary}>
          {busy ? "Saving…" : "Save module"}
        </button>
      </fieldset>
      <ErrorNote message={error} />
    </form>
  );
}

function MatrixEditor({ role }: { role: PermissionRole }) {
  const [rows, setRows] = useState<MatrixRow[]>([]);
  const [modules, setModules] = useState<PermissionModule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [permissions, modules] = await Promise.all([
          getPermissionMatrix(role, controller.signal),
          getPermissionModules(controller.signal),
        ]);
        if (!controller.signal.aborted) {
          setModules(modules);
          const combined = permissions.map((row) => ({ ...row }));
          for (const permissionModule of modules)
            if (
              permissionModule.code &&
              !combined.some((row) => row.module === permissionModule.code)
            )
              combined.push({
                module: permissionModule.code,
                name: permissionModule.name,
                can_create: false,
                can_read: false,
                can_update: false,
                can_delete: false,
              });
          setRows(combined);
          setDirty(false);
        }
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [role, revision]);
  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await savePermissionMatrix(
        role,
        rows.filter(
          (row) =>
            !modules.some(
              (module) => module.code === row.module && !module.is_active,
            ),
        ),
      );
      notifySuccess(
        `${role} permissions saved. Changes apply within about 5 seconds.`,
        "permission-save",
      );
      setDirty(false);
    } catch (error) {
      setError(errorText(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="mt-5 space-y-6">
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-brand-navy">
              {role} permissions
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Access applies to every account with this profile type. Admin
              retains full access.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => setRevision((value) => value + 1)}
            className={secondary}
          >
            Reload
          </button>
        </div>
        <ErrorNote message={error} />
        {loading ? (
          <p role="status" className="py-8 text-sm text-gray-500">
            Loading permissions…
          </p>
        ) : !error || rows.length > 0 ? (
          <>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-orange-50 text-brand-navy">
                  <tr>
                    <th className="rounded-l-lg p-3">Module</th>
                    {actions.map((action) => (
                      <th key={action} className="p-3 text-center capitalize">
                        {action.slice(4)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((row, index) => {
                    const permissionModule = modules.find(
                      (item) => item.code === row.module,
                    );
                    const inactive = permissionModule?.is_active === false;
                    return (
                      <tr key={row.module}>
                        <th
                          scope="row"
                          className="p-3 font-medium text-brand-navy"
                        >
                          {permissionModule?.name || row.name || row.module}
                          <span className="mt-1 block text-xs font-normal text-gray-500">
                            {row.module}
                            {inactive ? " · Admin only (inactive)" : ""}
                          </span>
                        </th>
                        {actions.map((action) => (
                          <td key={action} className="p-3 text-center">
                            <input
                              aria-label={`${row.module} ${action.slice(4)}`}
                              type="checkbox"
                              checked={!!row[action]}
                              disabled={busy || inactive}
                              onChange={(event) => {
                                setDirty(true);
                                setRows((current) =>
                                  current.map((item, i) =>
                                    i === index
                                      ? {
                                          ...item,
                                          [action]: event.target.checked,
                                        }
                                      : item,
                                  ),
                                );
                              }}
                              className="h-4 w-4 accent-brand-orange"
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {rows.length === 0 && (
              <p className="py-5 text-sm text-gray-500">
                No permission modules are available.
              </p>
            )}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-gray-500">
                Permission updates apply within about 5 seconds.
              </p>
              <button
                type="button"
                disabled={busy || !dirty || loading || rows.length === 0}
                onClick={() => void save()}
                className={primary}
              >
                {busy ? "Saving…" : "Save permissions"}
              </button>
            </div>
          </>
        ) : null}
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold text-brand-navy">
          Module settings
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {modules.map((module) => (
            <ModuleEditor
              key={`${module.id}-${revision}`}
              module={module}
              onSaved={() => setRevision((value) => value + 1)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

export default function PermissionsManager() {
  const [role, setRole] = useState<PermissionRole>("Teacher");
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <BackLink href="/admin/dashboard">Admin dashboard</BackLink>
      <h1 className="mt-5 text-2xl font-bold text-brand-navy">Permissions</h1>
      <p className="mb-5 mt-2 text-sm text-gray-500">
        Manage access to test categories, test series and test attempts.
      </p>
      <ModuleGate adminOnly>
        <Select
          aria-label="Profile type"
          value={role}
          onValueChange={(value) => setRole(value as PermissionRole)}
          options={roles.map((role) => ({ value: role, label: role }))}
          className="max-w-xs"
        />
        <MatrixEditor key={role} role={role} />
      </ModuleGate>
    </main>
  );
}
