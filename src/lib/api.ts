// ============================================================
// WEAISCHOOL TEC — Web Frontend API Client (PRODUCTION READY)
// Persistent Auth (30-Day JWT) + Non-Destructive Interceptors
// ============================================================

import axios, { AxiosInstance, AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from "axios";
import { authStorage } from "@/lib/authStorage";
import { noteLoad } from "@/lib/loadFailures";
import { useAuthStore } from "@/store/authStore";

// ─── BASE URL ───────────────────────────────────────────────
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  "https://weaischool-backend.onrender.com/api/v1";

// ─── AXIOS INSTANCE ─────────────────────────────────────────
const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 30000,
});

// A very fast double click: the same save, asked again while the first is still running (approval code and
// session refresh included), gets the first one's answer
const running = new Map<string, Promise<unknown>>();
const post = api.post.bind(api);
api.post = ((url: string, data?: unknown, config?: AxiosRequestConfig) => {
  if (data instanceof FormData) return post(url, data, config); // shortcut: a file sent twice is not caught, add when it matters
  const key = JSON.stringify([url, data, config]);
  const same = running.get(key);
  if (same) return same;
  const p = post(url, data, config).finally(() => running.delete(key));
  running.set(key, p);
  return p;
}) as typeof api.post;

// ─── HELPERS ────────────────────────────────────────────────
function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    authStorage.getItem("access_token") ||
    authStorage.getItem("token") ||
    authStorage.getItem("userToken")
  );
}

// ═══════════════════════════════════════════════════════════
// REQUEST INTERCEPTOR — Auto-attach token + tenant
// ═══════════════════════════════════════════════════════════
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (typeof window !== "undefined") {
      const token = getAccessToken();
      if (token && token !== "undefined" && token !== "null") {
        config.headers.Authorization = `Bearer ${token}`;
      }

      // Auto-attach tenant context (from URL /school/[slug]/...)
      const path = window.location.pathname;
      const schoolMatch = path.match(/^\/school\/([^/]+)/);
      if (schoolMatch && schoolMatch[1]) {
        const tenantSlug = schoolMatch[1];
        config.headers["X-Tenant-Slug"] = tenantSlug;

        const tenantId =
          localStorage.getItem(`tenant_id_${tenantSlug}`) ||
          localStorage.getItem("tenant_id") ||
          localStorage.getItem("tenantId");

        if (tenantId && tenantId !== "undefined" && tenantId !== "null") {
          config.headers["X-Tenant-ID"] = tenantId;
        }
      } else {
        // Global / Super Admin Context
        const tenantId =
          localStorage.getItem("tenant_id") ||
          localStorage.getItem("tenantId");
        if (tenantId && tenantId !== "undefined" && tenantId !== "null") {
          config.headers["X-Tenant-ID"] = tenantId;
        }
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// ═══════════════════════════════════════════════════════════
// RESPONSE INTERCEPTOR — SILENT TOKEN REFRESH
// ═══════════════════════════════════════════════════════════
// A 401 on a request that DID carry a token means the access token expired or
// was revoked. We then use the refresh token ONCE to get a new pair and retry.
// Only if the server REJECTS the refresh token is the session over → clear it and go to login.
// A timeout, network drop or server error (Render waking up) keeps the session; only that request fails.
// (A 401 on a request without a token is just rejected, as before, so a
// hydration race can never log anyone out.)

const AUTH_PATHS_WITHOUT_REFRESH = ["/auth/login", "/auth/refresh", "/auth/logout"];
const SESSION_KEYS = [
  "access_token", "token", "userToken", "refresh_token",
  "user", "user_info", "user_profile", "weaischool-admin-auth",
];

// A new access token, "rejected" (session really over) or "unreachable" (try again later)
type RefreshResult = string | "rejected" | "unreachable";
let refreshInFlight: Promise<RefreshResult> | null = null;

async function refreshAccessToken(): Promise<RefreshResult> {
  const refreshToken = authStorage.getItem("refresh_token");
  if (!refreshToken || refreshToken === "undefined" || refreshToken === "null") return "rejected";
  try {
    // Plain axios (not `api`) so this call never re-enters these interceptors
    const res = await axios.post(
      `${API_BASE_URL}/auth/refresh`,
      { refresh_token: refreshToken },
      { timeout: 20000, headers: { "Content-Type": "application/json" } }
    );
    const { access_token, refresh_token } = res.data || {};
    if (!access_token) return "unreachable";
    authStorage.setItem("access_token", access_token);
    authStorage.setItem("token", access_token);
    if (refresh_token) authStorage.setItem("refresh_token", refresh_token);
    return access_token as string;
  } catch (e) {
    const status = (e as AxiosError)?.response?.status;
    return status === 400 || status === 401 || status === 403 || status === 422 ? "rejected" : "unreachable";
  }
}

/** One refresh at a time: parallel 401s all wait for the same refresh call. */
export function getFreshAccessToken(): Promise<RefreshResult> {
  if (!refreshInFlight) {
    refreshInFlight = refreshAccessToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

/** Opens another branch of the school for this login. It holds the refresh slot, so a 401 elsewhere on the page
 *  meanwhile waits for the new branch's tokens instead of fetching (and saving) the old branch's again. */
export async function switchSchool(schoolId: string): Promise<void> {
  await refreshInFlight;
  const ask = () => axios.post(`${API_BASE_URL}/branches/switch`, { school_id: schoolId },
    { timeout: 20000, headers: { Authorization: `Bearer ${getAccessToken()}` } });
  const work = (async () => {
    const res = await ask().catch(async (e: AxiosError) => {
      if (e.response?.status !== 401) throw e;
      const token = await refreshAccessToken();
      if (token === "rejected") endSessionAndGoToLogin();
      if (token === "rejected" || token === "unreachable") throw e;
      return ask();
    });
    const { access_token, refresh_token } = res.data;
    useAuthStore.getState().setTokens(access_token, refresh_token);
    return access_token as string;
  })();
  refreshInFlight = work.catch(() => "unreachable" as const).finally(() => { refreshInFlight = null; });
  await work;
}

function endSessionAndGoToLogin() {
  SESSION_KEYS.forEach((k) => authStorage.removeItem(k));
  const school = window.location.pathname.match(/^\/school\/([^/]+)/);
  const target = school ? `/school/${school[1]}/login` : "/login";
  if (!window.location.pathname.startsWith(target)) {
    sessionStorage.setItem("session_ended", "1"); // providers.tsx says why on the login page
    window.location.href = target;
  }
}

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean; _ownerCode?: boolean };

// Risky Super Admin and school panel actions answer 428 OWNER_CODE_REQUIRED (backend app/utils/owner_code.py).
// The dashboard registers a box that asks for the code; "" = cancel, "resend" = send a new code.
export type OwnerCodeAsk = { email_hint?: string; action?: string; is_owner?: boolean; school?: boolean; wrong?: boolean; resent?: boolean };
let askOwnerCode: ((ask: OwnerCodeAsk) => Promise<string>) | null = null;
export const setOwnerCodeAsker = (fn: typeof askOwnerCode) => { askOwnerCode = fn; };

async function withOwnerCode(error: AxiosError, original: RetriableConfig) {
  type Err = { error?: { code?: string; message?: string; details?: Record<string, unknown> } };
  let details = (error.response?.data as Err)?.error?.details || {};
  let wrong = false;
  let resent = false;
  for (;;) {
    const code = await askOwnerCode!({ ...(details as OwnerCodeAsk), wrong, resent });
    resent = code === "resend";
    const retry = { ...original, _ownerCode: true, headers: original.headers } as RetriableConfig;
    retry.headers.delete?.("X-Owner-Code-Id");
    retry.headers.delete?.("X-Owner-Code");
    if (!code) {
      const body = error.response?.data as Err;
      if (body?.error) body.error.message = "Cancelled. Nothing was changed.";
      throw error;
    }
    if (code !== "resend") {
      retry.headers.set("X-Owner-Code-Id", String(details.challenge_id || ""));
      retry.headers.set("X-Owner-Code", code);
    }
    try {
      return await api(retry);
    } catch (e) {
      const err = (e as AxiosError).response?.data as Err;
      if (err?.error?.code === "OWNER_CODE_WRONG") { wrong = true; continue; }
      if (err?.error?.code === "OWNER_CODE_REQUIRED") { details = err.error.details || {}; wrong = false; continue; }
      throw e;
    }
  }
}

/** One 422 field error in plain words: "school_name" + "String should have at least 3 characters" → "School name: must have at least 3 characters" */
export const fieldError = (e: { field?: string; message?: string }) => {
  const field = (e.field ?? "").replace(/_/g, " ");
  const text = (e.message ?? "").replace(/^Value error, /, "").replace(/^(String|Input|Value) should /, "must ");
  return field ? `${field[0].toUpperCase()}${field.slice(1)}: ${text}` : text;
};

api.interceptors.response.use(
  (response) => { noteLoad(response.config.method, response.config.url, response.status); return response; },
  async (error: AxiosError) => {
    if (!axios.isCancel(error)) noteLoad(error.config?.method, error.config?.url, error.response?.status);
    const original = error.config as RetriableConfig | undefined;
    const url = original?.url || "";
    const isAuthCall = AUTH_PATHS_WITHOUT_REFRESH.some((p) => url.includes(p));
    const hadToken = Boolean(original?.headers?.Authorization);

    // Backend errors are {"error": {"message"}}; many pages read `detail`, so give them the real reason.
    const body = error.response?.data as { detail?: unknown; error?: { message?: string; details?: { errors?: { field?: string; message?: string }[] } } } | undefined;
    const first = body?.error?.details?.errors?.[0]; // 422: say which field is wrong
    if (body && typeof body === "object" && body.detail === undefined && body.error?.message) {
      if (first?.message) body.error.message = fieldError(first); // instead of "Request validation failed"
      body.detail = body.error.message;
      error.message = body.error.message; // pages that show err.message
    }

    const errCode = (error.response?.data as { error?: { code?: string } })?.error?.code;
    if (errCode === "OWNER_CODE_REQUIRED" && original && !original._ownerCode && askOwnerCode) {
      return withOwnerCode(error, original);
    }

    if (
      typeof window !== "undefined" &&
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      !isAuthCall &&
      hadToken
    ) {
      original._retried = true;
      const newToken = await getFreshAccessToken();
      if (newToken === "unreachable") {
        console.warn("[API Client] Could not refresh the session (server busy or offline) — staying logged in.");
        return Promise.reject(error);
      }
      if (newToken !== "rejected") {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      }
      console.warn("[API Client] Session expired — redirecting to login.");
      endSessionAndGoToLogin();
    }
    return Promise.reject(error);
  }
);

/**
 * Drop-in replacement for fetch() for pages that call the API directly:
 * on a 401 for a request that carried a real token it refreshes once and
 * retries, exactly like the axios interceptor above.
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  let res = await authFetchOnce(input, init);
  // Same approval-code box as withOwnerCode above, for pages that use fetch
  let details: Record<string, unknown> = {};
  let resent = false;
  while (askOwnerCode && (res.status === 428 || res.status === 400)) {
    const body = await res.clone().json().catch(() => null);
    const wrong = body?.error?.code === "OWNER_CODE_WRONG";
    if (!wrong && body?.error?.code !== "OWNER_CODE_REQUIRED") return res;
    if (!wrong) details = body.error.details || {};
    const code = await askOwnerCode({ ...(details as OwnerCodeAsk), wrong, resent });
    resent = code === "resend";
    if (!code) {
      body.error.message = "Cancelled. Nothing was changed.";
      return new Response(JSON.stringify(body), { status: res.status, headers: { "Content-Type": "application/json" } });
    }
    const headers = new Headers(init.headers);
    if (code !== "resend") {
      headers.set("X-Owner-Code-Id", String(details.challenge_id || ""));
      headers.set("X-Owner-Code", code);
    }
    res = await authFetchOnce(input, { ...init, headers });
  }
  return res;
}

async function authFetchOnce(input: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(input, init).catch((e) => { if (!init.signal?.aborted) noteLoad(init.method, input, undefined); throw e; });
  noteLoad(init.method, input, res.status);
  const auth = new Headers(init.headers).get("Authorization") || "";
  const hadToken = /^Bearer\s+(?!null$|undefined$)\S+$/.test(auth);
  if (res.status !== 401 || typeof window === "undefined" || !hadToken) return res;

  const newToken = await getFreshAccessToken();
  if (newToken === "unreachable") return res;
  if (newToken === "rejected") {
    endSessionAndGoToLogin();
    return res;
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${newToken}`);
  return fetch(input, { ...init, headers });
}

// ═══════════════════════════════════════════════════════════
// AUTHENTICATION APIs
// ═══════════════════════════════════════════════════════════
// Random id kept per browser, so signing in again here replaces this browser's old device session
function browserId(): string {
  let id = localStorage.getItem("weai_device_id");
  if (!id) {
    id = crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem("weai_device_id", id);
  }
  return id;
}

export const authApi = {
  login: (email: string, password: string, tenant_slug?: string) =>
    api.post("/auth/login", {
      email,
      password,
      ...(tenant_slug ? { tenant_slug } : {}),
    }, { headers: { "X-Device-Id": browserId() } }),

  // Second step when the login answer is { otp_required: true, challenge_id }
  verifyLoginCode: (challenge_id: string, code: string) =>
    api.post("/auth/login/verify-code", { challenge_id, code }, { headers: { "X-Device-Id": browserId() } }),
  resendLoginCode: (challenge_id: string) =>
    api.post("/auth/login/resend-code", { challenge_id }),

  changePassword: (current_password: string, new_password: string) =>
    api.post("/auth/change-password", { current_password, new_password }),

  // Forgot password: email code, then a new password
  /** Sign-in page: the school at this address; name null = there is none */
  schoolAt: (slug: string) => api.get<{ name: string | null }>("/auth/school", { params: { slug } }),

  forgotPassword: (email: string, tenant_slug?: string) =>
    api.post("/auth/forgot-password", { email, ...(tenant_slug ? { tenant_slug } : {}) }),
  resendResetCode: (challenge_id: string) => api.post("/auth/forgot-password/resend", { challenge_id }),
  resetPassword: (challenge_id: string, code: string, new_password: string) =>
    api.post("/auth/forgot-password/reset", { challenge_id, code, new_password }),

  // Revokes this session's access token AND refresh token on the server
  logout: () =>
    api
      .post("/auth/logout", {
        refresh_token:
          (typeof window !== "undefined" && authStorage.getItem("refresh_token")) || undefined,
      })
      .catch(() => null),

  me: () => api.get("/auth/me"),

  // Devices this login is signed in on, and the panel device limit (Settings > Security)
  sessions: () => api.get("/auth/sessions"),
  signOutDevice: (sid: string) => api.delete(`/auth/sessions/${sid}`),
  signOutOtherDevices: () => api.post("/auth/sessions/sign-out-others"),
  security: () => api.get("/auth/security"),
  setDeviceLimit: (max_devices: number) => api.put("/auth/security", { max_devices }),
  signOutUserDevice: (userId: string, sid: string) => api.delete(`/auth/security/sessions/${userId}/${sid}`),

  refresh: (refresh_token: string) =>
    api.post("/auth/refresh", { refresh_token }),

  sendOtp: (phone: string, tenant_slug?: string) =>
    api.post("/auth/send-otp", { phone, tenant_slug }),

  verifyOtp: (phone: string, otp: string, tenant_slug?: string) =>
    api.post("/auth/verify-otp", { phone, otp, tenant_slug }),
};

// ═══════════════════════════════════════════════════════════
// TENANTS (SCHOOLS) APIs
// ═══════════════════════════════════════════════════════════
export const tenantApi = {
  list: (page = 1, perPage = 10, search?: string, status?: string) =>
    api.get("/tenants", {
      params: { page, per_page: perPage, search, status },
    }),

  get: (id: string) => api.get(`/tenants/${id}`),

  create: (data: Record<string, unknown>) => api.post("/tenants", data),

  update: (id: string, data: Record<string, unknown>) =>
    api.patch(`/tenants/${id}`, data),

  updatePlan: (
    id: string,
    data: { plan: string; max_students: number; max_staff: number }
  ) => api.patch(`/tenants/${id}/plan`, data),

  delete: (id: string) => api.delete(`/tenants/${id}`),
  // Step 1 of Create school: checks the form and emails a code to the new school's admin
  emailCode: (data: object) => api.post("/tenants/email-code", data),
  resendEmailCode: (challenge_id: string) => api.post("/tenants/email-code/resend", { challenge_id }),
  // Logged in the Activity Log; a suspended school cannot log in or use the API
  suspend: (id: string, reason: string) => api.post(`/tenants/${id}/suspend`, { reason }),
  activate: (id: string) => api.post(`/tenants/${id}/activate`),
  adminEmailCode: (id: string, email: string) => api.post(`/tenants/${id}/admin-email/code`, { email }),
  changeAdminEmail: (id: string, body: { email: string; challenge_id: string; code: string }) => api.post(`/tenants/${id}/admin-email`, body),
  resetAdminPassword: (id: string, password: string) => api.post(`/tenants/${id}/admin-password`, { password }),

  updateFeatures: (id: string, features: Record<string, boolean>) =>
    api.patch(`/tenants/${id}/features`, { features_enabled: features }),

  getBySlug: (slug: string) => api.get(`/tenants/slug/${slug}`),
};

// ═══════════════════════════════════════════════════════════
// ADMIN DASHBOARD APIs
// ═══════════════════════════════════════════════════════════
export const adminApi = {
  stats: () => api.get("/admin/stats"),
  dashboard: () => api.get("/admin/dashboard"),
};

// ═══════════════════════════════════════════════════════════
// GOD MODE APIs (Super Admin Tools)
// ═══════════════════════════════════════════════════════════
export const godModeApi = {
  dashboard: () => api.get("/god-mode/dashboard"),
  // Control Room (owner only); every POST asks for the owner code (428 → OwnerCodeDialog)
  status: () => api.get("/god-mode/status"),
  bills: () => api.get("/god-mode/bills"),
  pauseService: (data: { service: string; tenant_id?: string; paused: boolean; reason: string }) =>
    api.post("/god-mode/bills/pause", data),
  live: () => api.get("/god-mode/live"),
  appCrashes: () => api.get("/god-mode/app-crashes"),
  schools: () => api.get("/god-mode/schools"),
  controls: () => api.get("/god-mode/controls"),
  setMaintenance: (data: { on: boolean; message?: string; reason: string }) =>
    api.post("/god-mode/controls/maintenance", data),
  setDisabledModules: (disabled: string[], reason: string) =>
    api.post("/god-mode/controls/modules", { disabled, reason }),
  killSessions: (data: { scope: "user" | "school" | "all"; user_id?: string; tenant_id?: string; reason: string }) =>
    api.post("/god-mode/controls/sessions", data),
  runJob: (job: string, reason: string) => api.post(`/god-mode/controls/jobs/${job}`, { reason }),
  clearTenantCache: (tenantId: string, reason: string) =>
    api.post(`/god-mode/cache/clear/${tenantId}`, { reason }),
  dbTables: () => api.get("/god-mode/db/tables"),
  listMigrations: () => api.get("/god-mode/migrations"),
  redisKeys: (pattern = "*") =>
    api.get("/god-mode/redis/keys", { params: { pattern } }),
  getRedisValue: (key: string) =>
    api.get(`/god-mode/redis/key/${encodeURIComponent(key)}`),
  deleteRedisKey: (key: string) =>
    api.delete(`/god-mode/redis/key/${encodeURIComponent(key)}`),
  auditSchools: (days: number, search = "") =>
    api.get("/god-mode/audit-logs/schools", { params: search ? { days, search } : { days } }),
  auditSchool: (tenantId: string, days: number) =>
    api.get(`/god-mode/audit-logs/schools/${tenantId}`, { params: { days } }),
  auditLogs: (page = 1, perPage = 50, filters: Record<string, string> = {}) =>
    api.get("/god-mode/audit-logs", {
      params: { page, per_page: perPage, ...filters },
    }),
};

// ═══════════════════════════════════════════════════════════
// ACADEMIC YEARS APIs
// ═══════════════════════════════════════════════════════════
export const academicYearApi = {
  list: () => api.get("/academic-years"),
  get: (id: string) => api.get(`/academic-years/${id}`),
  create: (data: Record<string, unknown>) =>
    api.post("/academic-years", data),
  update: (id: string, data: Record<string, unknown>) =>
    api.put(`/academic-years/${id}`, data),
  delete: (id: string) => api.delete(`/academic-years/${id}`),
  setCurrent: (id: string) => api.post(`/academic-years/${id}/set-current`),
};

// ═══════════════════════════════════════════════════════════
// CLASSES APIs
// ═══════════════════════════════════════════════════════════
export const classApi = {
  list: (academicYearId?: string) =>
    api.get("/classes", { params: { academic_year_id: academicYearId } }),
  get: (id: string) => api.get(`/classes/${id}`),
  create: (data: Record<string, unknown>) => api.post("/classes", data),
  update: (id: string, data: Record<string, unknown>) =>
    api.patch(`/classes/${id}`, data),
  delete: (id: string) => api.delete(`/classes/${id}`),
};

// ═══════════════════════════════════════════════════════════
// SECTIONS APIs
// ═══════════════════════════════════════════════════════════
export const sectionApi = {
  listByClass: (classId: string) =>
    api.get(`/classes/${classId}/sections`),

  create: (
    classId: string,
    data: {
      name: string;
      max_students: number;
      medium?: string;
      class_id?: string;
      academic_year_id?: string;
    }
  ) =>
    api.post(`/classes/${classId}/sections`, {
      name: data.name,
      max_students: data.max_students,
      max_capacity: data.max_students,
      capacity: data.max_students,
      academic_year_id: data.academic_year_id || null,
    }),

  update: (sectionId: string, data: { name?: string; max_students: number }) =>
    api.patch(`/sections/${sectionId}`, data),

  delete: (sectionId: string) => api.delete(`/sections/${sectionId}`),

  /** staffId null = back to automatic (period-1 teacher from the timetable) */
  setClassTeacher: (sectionId: string, staffId: string | null) =>
    api.patch(`/sections/${sectionId}/class-teacher`, { staff_id: staffId }),
};

// ═══════════════════════════════════════════════════════════
// SUBJECTS APIs
// ═══════════════════════════════════════════════════════════
export const subjectApi = {
  list: () => api.get("/subjects"),
  create: (data: { name: string; code?: string; type?: string }) =>
    api.post("/subjects", data),
};

// ═══════════════════════════════════════════════════════════
// TIMETABLE APIs
// ═══════════════════════════════════════════════════════════
export const timetableApi = {
  get: (classId: string, sectionId?: string | null) =>
    api.get("/timetables", {
      params: { class_id: classId, section_id: sectionId || undefined },
    }),
  save: (data: Record<string, unknown>) => api.post("/timetables", data),
};

// ═══════════════════════════════════════════════════════════
// STUDENTS APIs
// ═══════════════════════════════════════════════════════════
export const studentApi = {
  list: (params?: {
    page?: number;
    per_page?: number;
    search?: string;
    class_id?: string;
    section_id?: string;
    status?: string;
  }) =>
    api.get("/students/", {
      params: {
        page: params?.page || 1,
        per_page: params?.per_page || 50,
        search: params?.search || undefined,
        class_id: params?.class_id || undefined,
        section_id: params?.section_id || undefined,
        status: params?.status || undefined,
      },
    }),

  get: (id: string) => api.get(`/students/${id}`),

  create: (data: Record<string, unknown>) => api.post("/students/", data),

  update: (id: string, data: Record<string, unknown>) =>
    api.put(`/students/${id}`, data),

  delete: (id: string) => api.delete(`/students/${id}`),

  uploadPhoto: (id: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post(`/students/${id}/photo`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  deletePhoto: (id: string) => api.delete(`/students/${id}/photo`),

  transfer: (
    id: string,
    data: {
      new_section_id: string;
      roll_number?: string;
    }
  ) => api.post(`/students/${id}/transfer`, data),

  // All or nothing. no_roll: names whose roll number was already used in the new section
  moveMany: (ids: string[], new_section_id: string) =>
    api.post<{ moved: number; dues_moved: number; dues_removed: number; no_roll: string[] }>("/students/bulk-move", {
      students: ids.map((student_id) => ({ student_id })), new_section_id,
    }),

  downloadTemplate: () =>
    api.get("/students/template", { responseType: "blob" }),

  bulkPreview: (file: File, sectionId?: string) => {
    const formData = new FormData();
    formData.append("file", file);
    if (sectionId) formData.append("section_id", sectionId);
    return api.post("/students/bulk-preview", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  bulkConfirm: (file: File, sectionId?: string) => {
    const formData = new FormData();
    formData.append("file", file);
    if (sectionId) formData.append("section_id", sectionId);
    return api.post("/students/bulk-confirm", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  exportCsv: (params?: { class_id?: string; section_id?: string; status?: string }) =>
    api.get("/students/export", {
      params: {
        class_id: params?.class_id || undefined,
        section_id: params?.section_id || undefined,
        status: params?.status || undefined,
      },
      responseType: "blob",
    }),

  linkParent: (
    studentId: string,
    data: {
      parent_id: string;
      relation: string;
      is_primary_contact?: boolean;
      receives_notifications?: boolean;
      is_fee_payer?: boolean;
    }
  ) => api.post(`/students/${studentId}/parents`, data),

  getParents: (studentId: string) =>
    api.get(`/students/${studentId}/parents`),

  listDocuments: (studentId: string) =>
    api.get(`/students/${studentId}/documents`),

  uploadDocument: (studentId: string, documentType: string, file: File) => {
    const formData = new FormData();
    formData.append("document_type", documentType);
    formData.append("file", file);
    return api.post(`/students/${studentId}/documents`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  markPaperDocument: (studentId: string, documentType: string) => {
    const formData = new FormData();
    formData.append("document_type", documentType);
    return api.post(`/students/${studentId}/documents/paper`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  documentFile: (studentId: string, documentId: string) =>
    api.get(`/students/${studentId}/documents/${documentId}/file`, { responseType: "blob" }),

  deleteDocument: (studentId: string, documentId: string) =>
    api.delete(`/students/${studentId}/documents/${documentId}`),

  verifyDocument: (studentId: string, documentId: string) =>
    api.patch(`/students/${studentId}/documents/${documentId}/verify`),
};

// Document slots of a student or a staff member (same endpoints under /students or /staff)
export const docsApi = (base: "students" | "staff") => ({
  listDocuments: (id: string) => api.get(`/${base}/${id}/documents`),
  uploadDocument: (id: string, documentType: string, file: File) => {
    const formData = new FormData();
    formData.append("document_type", documentType);
    formData.append("file", file);
    return api.post(`/${base}/${id}/documents`, formData, { headers: { "Content-Type": "multipart/form-data" } });
  },
  markPaperDocument: (id: string, documentType: string) => {
    const formData = new FormData();
    formData.append("document_type", documentType);
    return api.post(`/${base}/${id}/documents/paper`, formData, { headers: { "Content-Type": "multipart/form-data" } });
  },
  documentFile: (id: string, documentId: string) =>
    api.get(`/${base}/${id}/documents/${documentId}/file`, { responseType: "blob" }),
  deleteDocument: (id: string, documentId: string) => api.delete(`/${base}/${id}/documents/${documentId}`),
  verifyDocument: (id: string, documentId: string) => api.patch(`/${base}/${id}/documents/${documentId}/verify`),
});

// ═══════════════════════════════════════════════════════════
// PARENTS APIs
// ═══════════════════════════════════════════════════════════
export const parentApi = {
  list: (params?: { page?: number; per_page?: number; search?: string }) =>
    api.get("/parents/", {
      params: {
        page: params?.page || 1,
        per_page: params?.per_page || 50,
        search: params?.search || undefined,
      },
    }),

  get: (id: string) => api.get(`/parents/${id}`),

  create: (data: Record<string, unknown>) => api.post("/parents/", data),

  update: (id: string, data: Record<string, unknown>) =>
    api.patch(`/parents/${id}`, data),

  delete: (id: string) => api.delete(`/parents/${id}`),

  findByPhone: (phone: string) =>
    api.get(`/parents/search`, { params: { phone } }),
};

// ═══════════════════════════════════════════════════════════
// STAFF APIs
// ═══════════════════════════════════════════════════════════
export const staffApi = {
  list: (page = 1, perPage = 20, search?: string) =>
    api.get("/staff", {
      params: { page, per_page: perPage, search },
    }),
  get: (id: string) => api.get(`/staff/${id}`),
  create: (data: Record<string, unknown>) => api.post("/staff", data),
  update: (id: string, data: Record<string, unknown>) =>
    api.put(`/staff/${id}`, data),
  delete: (id: string) => api.delete(`/staff/${id}`),
};

// ═══════════════════════════════════════════════════════════
// HEALTH CHECK APIs
// ═══════════════════════════════════════════════════════════
export const healthApi = {
  check: () => axios.get(`${API_BASE_URL.replace("/api/v1", "")}/health`),
  detailed: () =>
    axios.get(`${API_BASE_URL.replace("/api/v1", "")}/health/detailed`),
};

export const udiseApi = {
  students: (params: { class_id?: string; section_id?: string; search?: string }) =>
    api.get("/udise/students", { params }),
  downloadSheet: (params: { class_id?: string; section_id?: string }) =>
    api.get("/udise/sheet", { params, responseType: "blob" }),
  previewSheet: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post("/udise/sheet/preview", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  studentCheck: (studentId: string) => api.get(`/udise/student/${studentId}/check`),
  downloadReport: (params: { class_id?: string; section_id?: string }) =>
    api.get("/udise/report", { params, responseType: "blob" }),
  applySheet: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post("/udise/sheet/apply", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
};

export default api;

// Super Admin finance (backend routers/platform_finance.py)
// Super Admin "Apps": one branded mobile app per school (backend routers/school_apps.py)
export const appsApi = {
  list: () => api.get("/platform/apps"),
  get: (tenantId: string) => api.get(`/platform/apps/${tenantId}`),
  save: (tenantId: string, body: object) => api.put(`/platform/apps/${tenantId}`, body),
  uploadIcon: (tenantId: string, file: File) => {
    const fd = new FormData(); fd.append("file", file);
    return api.post(`/platform/apps/${tenantId}/icon`, fd, { headers: { "Content-Type": "multipart/form-data" } });
  },
  icon: (tenantId: string) => api.get(`/platform/apps/${tenantId}/icon`, { responseType: "blob" }),
  uploadFirebase: (file: File) => {
    const fd = new FormData(); fd.append("file", file);
    return api.post("/platform/apps/firebase", fd, { headers: { "Content-Type": "multipart/form-data" } });
  },
  build: (tenantId: string, profile: "preview" | "production") => api.post(`/platform/apps/${tenantId}/build`, { profile }),
  update: (message: string, tenantIds?: string[]) => api.post("/platform/apps/update", { message, tenant_ids: tenantIds }),
  tick: (tenantId: string, key: string, done: boolean) => api.put(`/platform/apps/${tenantId}/checklist`, { key, done }),
  cancelJob: (tenantId: string, jobId: string) => api.post(`/platform/apps/${tenantId}/jobs/${jobId}/cancel`),
  devices: (tenantId: string) => api.get(`/platform/apps/${tenantId}/devices`),
  testPush: (tenantId: string, email: string) => api.post(`/platform/apps/${tenantId}/test-push`, { email }),
  remove: (tenantId: string) => api.delete(`/platform/apps/${tenantId}`),
};

export const platformApi = {
  overview: (month?: string) => api.get("/platform/finance/overview", { params: month ? { month } : {} }),
  plans: () => api.get("/platform/plans"),
  createPlan: (body: object) => api.post("/platform/plans", body),
  updatePlan: (id: string, body: object) => api.put(`/platform/plans/${id}`, body),
  deletePlan: (id: string) => api.delete(`/platform/plans/${id}`),
  billing: (month?: string) => api.get("/platform/billing", { params: month ? { month } : {} }),
  setBilling: (tenantId: string, body: object) => api.put(`/platform/billing/${tenantId}`, body),
  setPaidTill: (tenantId: string, body: { paid_till: string | null; reason: string }) => api.put(`/platform/billing/${tenantId}/paid-till`, body),
  payments: (params: Record<string, string> = {}) => api.get("/platform/payments", { params }),
  recordPayment: (body: object) => api.post("/platform/payments", body),
  cancelPayment: (id: string, reason: string) => api.post(`/platform/payments/${id}/cancel`, { reason }),
  expenses: (params: Record<string, string> = {}) => api.get("/platform/expenses", { params }),
  addExpense: (body: object) => api.post("/platform/expenses", body),
  cancelExpense: (id: string, reason: string) => api.post(`/platform/expenses/${id}/cancel`, { reason }),
  usage: (month?: string) => api.get("/platform/usage", { params: month ? { month } : {} }),
  setRates: (body: object) => api.put("/platform/rates", body),
};

// Super Admin → Members: the owner's team (backend routers/sa_members.py, owner only)
export const membersApi = {
  list: () => api.get("/platform/members"),
  emailCode: (email: string) => api.post("/platform/members/email-code", { email }),
  resendEmailCode: (challenge_id: string) => api.post("/platform/members/email-code/resend", { challenge_id }),
  add: (body: object) => api.post("/platform/members", body),
  update: (id: string, body: object) => api.patch(`/platform/members/${id}`, body),
  setPassword: (id: string, password: string) => api.post(`/platform/members/${id}/password`, { password }),
  signOut: (id: string) => api.post(`/platform/members/${id}/sign-out`),
  remove: (id: string) => api.delete(`/platform/members/${id}`),
  codeAccess: () => api.get("/platform/members/code-access"),
  setCodeAccess: (id: string, body: { username: string; access: Record<string, string> }) => api.put(`/platform/members/${id}/code-access`, body),
  activity: (params: Record<string, string | number | boolean>) => api.get("/platform/members/activity", { params }),
};
