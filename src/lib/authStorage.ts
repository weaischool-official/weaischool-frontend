// The Super Admin panel and the school panels keep separate logins in the same browser:
// outside /school/... the login keys get an "sa:" prefix, so signing in to one never changes the other.
const AUTH_KEYS = new Set([
  "access_token", "token", "userToken", "refresh_token", "user", "user_info", "user_profile", "weaischool-admin-auth",
]);

const key = (k: string) =>
  AUTH_KEYS.has(k) && typeof window !== "undefined" && !window.location.pathname.startsWith("/school/") ? `sa:${k}` : k;

export const authStorage = {
  getItem: (k: string) => localStorage.getItem(key(k)),
  setItem: (k: string, v: string) => localStorage.setItem(key(k), v),
  removeItem: (k: string) => localStorage.removeItem(key(k)),
};
