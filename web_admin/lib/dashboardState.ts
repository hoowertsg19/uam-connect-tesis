export function notificationDestination(notification: {
  type?: string;
  metadata?: Record<string, unknown> | null;
}): string | null {
  const { type, metadata: m } = notification;
  const id = (value: unknown) =>
    typeof value === "string" && value.trim()
      ? encodeURIComponent(value)
      : null;
  if (type === "ACCOUNT_VERIFICATION" && id(m?.subjectUserId))
    return `/dashboard/usuarios/${id(m?.subjectUserId)}`;
  if (
    type === "COMPANY_APPROVAL" &&
    id(m?.companyProfileId || m?.companyUserId)
  )
    return `/dashboard/empresas/${id(m?.companyProfileId || m?.companyUserId)}`;
  if (
    ["VACANCY_STATUS", "VACANCY_APPROVAL", "NEW_VACANCY"].includes(
      type ?? "",
    ) &&
    id(m?.jobId)
  )
    return `/dashboard/vacantes/${id(m?.jobId)}`;
  return null;
}
export function paginateRows<T>(rows: T[], requestedPage: number, limit = 20) {
  const totalPages = Math.max(1, Math.ceil(rows.length / limit));
  const page = Math.min(totalPages, Math.max(1, requestedPage));
  return {
    rows: rows.slice((page - 1) * limit, page * limit),
    page,
    totalPages,
    total: rows.length,
  };
}
