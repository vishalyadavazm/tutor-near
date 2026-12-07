/** Match API profile types to the roles used by the frontend. */
export function normalizeSessionRole(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const role = value.trim().toLowerCase();
  if (role === "parent") return "student";
  return ["admin", "staff", "teacher", "student"].includes(role) ? role : null;
}

export function permissionSessionMismatch(
  account: { is_admin: boolean; profile_type: string },
  storedRole: string | null,
): boolean {
  const role = account.is_admin
    ? "admin"
    : normalizeSessionRole(account.profile_type);
  return (
    !role ||
    (!account.is_admin && role === "admin") ||
    role !== normalizeSessionRole(storedRole)
  );
}
