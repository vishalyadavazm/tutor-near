import api from "@/lib/axios";
import { API } from "@/constants/api";
import type { MyPermissions, PermissionRole } from "@/lib/test-series";

export interface MatrixRow {
  module: string;
  name: string;
  can_create: boolean;
  can_read: boolean;
  can_update: boolean;
  can_delete: boolean;
}
export interface PermissionModule {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}
const snapshots = new Map<string, { data: MyPermissions; etag?: string }>();
const pending = new Map<string, Promise<MyPermissions>>();

export async function getMyPermissions(
  session: string,
): Promise<MyPermissions> {
  const existing = pending.get(session);
  if (existing) return existing;
  const request = (async () => {
    const cached = snapshots.get(session);
    const response = await api.get<{ data: MyPermissions }>(API.PERMISSION_ME, {
      headers: cached?.etag ? { "If-None-Match": cached.etag } : undefined,
      validateStatus: (status) => status === 200 || status === 304,
    });
    if (response.status === 304) {
      if (!cached)
        throw new Error("Permission response could not be refreshed.");
      return cached.data;
    }
    const data = response.data.data;
    if (!data || typeof data.is_admin !== "boolean" || !data.permissions)
      throw new Error("Unexpected permission response.");
    // Keep only the current session; never persist access rights in local storage.
    snapshots.clear();
    snapshots.set(session, { data, etag: response.headers.etag });
    return data;
  })();
  pending.set(session, request);
  try {
    return await request;
  } finally {
    pending.delete(session);
  }
}

export async function getPermissionMatrix(
  role: PermissionRole,
  signal?: AbortSignal,
): Promise<MatrixRow[]> {
  const response = await api.get<{ data: { permissions: MatrixRow[] } }>(
    `${API.PERMISSION_MATRIX}/${role}`,
    { signal },
  );
  if (!Array.isArray(response.data.data?.permissions))
    throw new Error("Unexpected permission matrix response.");
  return response.data.data.permissions;
}

export async function savePermissionMatrix(
  role: PermissionRole,
  permissions: MatrixRow[],
): Promise<void> {
  await api.put(`${API.PERMISSION_MATRIX}/${role}`, {
    permissions: permissions.map(
      ({ module, can_create, can_read, can_update, can_delete }) => ({
        module,
        can_create,
        can_read,
        can_update,
        can_delete,
      }),
    ),
  });
}

export async function getPermissionModules(
  signal?: AbortSignal,
): Promise<PermissionModule[]> {
  const records: PermissionModule[] = [];
  for (let page = 1; ; page += 1) {
    const response = await api.get<{
      data: (PermissionModule & { module?: string })[];
      info?: { more_records: boolean };
    }>(API.PERMISSION_MODULES, {
      params: { page, per_page: 100, sort: "id" },
      signal,
    });
    if (!Array.isArray(response.data.data))
      throw new Error("Unexpected permission module response.");
    records.push(
      ...response.data.data.map((item) => ({
        ...item,
        code: item.code || item.module || "",
      })),
    );
    if (!response.data.info?.more_records || !response.data.data.length)
      return records;
  }
}

export async function updatePermissionModule(
  id: number,
  payload: { name: string; is_active: boolean },
): Promise<void> {
  await api.patch(`${API.PERMISSION_MODULES}/${id}`, payload);
}
