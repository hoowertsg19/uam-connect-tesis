const routeId = /^[a-zA-Z0-9_-]{1,100}$/;

export function isResourceId(value: string): boolean {
  return routeId.test(value);
}

export function parseComparisonIds(value: string | string[] | null | undefined, limit: number, minimum = 2): string[] {
  if (typeof value !== "string" || value.length > limit * 101 - 1) return [];
  const ids = value.split(",");
  if (ids.length < minimum || ids.length > limit || !ids.every(isResourceId)) return [];
  return new Set(ids).size === ids.length ? ids : [];
}

const legacyRoot = /^\/(?:welcome|role-selection|login|company-login|student-dashboard|student-job-compare|student-profile-edit|student-profile-completion|student-skills|student-notifications|student-preferences|student-notification-preferences|student-account|student-account-security|student-settings|student-help|company-dashboard|company-notifications|company-vacancies|company-vacancy-preview|create-vacancy|company-profile|company-gallery|company-settings|company-reports)$/;
const legacyResource = /^\/(?:student-job-detail|student-company|student-application-detail|company-notifications)\/[\w-]{1,100}$/;
const legacyCompanyVacancy = /^\/company-vacancies\/[\w-]{1,100}\/(?:edit|preview|compare|applicants(?:\/[\w-]{1,100})?)$/;
const legacyExperience = /^\/student-profile-experience-projects(?:\/new|\/[\w-]{1,100}\/edit)?$/;

export function legacyFlutterTarget(raw: string): string | null {
  if (raw.length > 1200) return null;
  const question = raw.indexOf("?");
  const pathname = question === -1 ? raw : raw.slice(0, question);
  if (![legacyRoot, legacyResource, legacyCompanyVacancy, legacyExperience].some((shape) => shape.test(pathname))) return null;
  const source = new URLSearchParams(question === -1 ? "" : raw.slice(question + 1));
  const query = new URLSearchParams();
  const allowed = pathname === "/student-dashboard"
    ? ["tab", "view", "type", "modality", "location", "career", "sector", "published", "acceptingOnly", "sort", "page"]
    : pathname === "/company-reports" ? ["page"] : [];
  for (const key of allowed) {
    const values = source.getAll(key);
    const value = values[0];
    if (values.length === 1 && value !== undefined && value.length <= 200) query.set(key, value);
  }
  if (pathname === "/company-vacancy-preview") {
    const ids = source.getAll("jobId");
    const id = ids[0];
    if (ids.length === 1 && id && isResourceId(id)) query.set("jobId", id);
  }
  if (pathname === "/student-job-compare" || pathname.endsWith("/compare")) {
    const values = source.getAll("ids");
    const ids = parseComparisonIds(values.length === 1 ? values[0] : null, pathname.startsWith("/student-") ? 2 : 3);
    if (ids.length) query.set("ids", ids.join(","));
  }
  return query.size ? `${pathname}?${query}` : pathname;
}
