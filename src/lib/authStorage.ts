// Each login in this browser has its own keys, so two schools in two tabs never use each other's login:
// - outside /school/... (the Super Admin panel) the keys get an "sa:" prefix,
// - a school page uses the keys of the login saved for its address: "login_of:<slug>" = user id, "access_token:<user id>".
// Branches of one school point to the same login: it is open in one branch at a time.
const AUTH_KEYS = [
  "access_token", "token", "userToken", "refresh_token", "user", "user_info", "user_profile", "weaischool-admin-auth",
];

const pageSchool = () => window.location.pathname.match(/^\/school\/([^/]+)/)?.[1];
const loginOf = (slug: string) => localStorage.getItem(`login_of:${slug}`) ?? "";
let signedInAt = ""; // signed in on another school's page: its own login is used until its dashboard loads

const key = (k: string) => {
  if (!AUTH_KEYS.includes(k) || typeof window === "undefined") return k;
  const slug = signedInAt || pageSchool();
  return slug ? `${k}:${loginOf(slug)}` : `sa:${k}`;
};

/** The school's pages use this login from now on. A login no school uses any more is removed. */
function setLogin(slug: string, userId: string) {
  const old = loginOf(slug);
  localStorage.setItem(`login_of:${slug}`, userId);
  const used = Object.keys(localStorage).some((k) => k.startsWith("login_of:") && localStorage.getItem(k) === old);
  if (old && !used) AUTH_KEYS.forEach((k) => localStorage.removeItem(`${k}:${old}`));
}

export const authStorage = {
  getItem: (k: string) => localStorage.getItem(key(k)),
  setItem: (k: string, v: string) => localStorage.setItem(key(k), v),
  removeItem: (k: string) => localStorage.removeItem(key(k)),

  /** Before the new tokens are saved on a school's sign-in page. */
  signIn(slug: string, userId: string) {
    setLogin(slug, userId);
    signedInAt = slug === pageSchool() ? "" : slug;
  },

  /** Another branch uses this page's login too; `force` also when somebody else is signed in there. */
  shareWith(slug: string, force = false) {
    const mine = loginOf(pageSchool() ?? "");
    if (mine && (force || !localStorage.getItem(`access_token:${loginOf(slug)}`))) setLogin(slug, mine);
  },
};

// Logins saved before each school had its own keys: move them, so nobody has to sign in again
if (typeof window !== "undefined" && localStorage.getItem("access_token")) {
  try {
    const { id } = JSON.parse(localStorage.getItem("weaischool-admin-auth") || "{}").state.user;
    // The token says whose login it is, the saved user may be another tab's
    const { sub, tenant_id } = JSON.parse(atob(localStorage.getItem("access_token")!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (sub !== id) throw new Error("mixed logins");
    const slugs = Object.keys(localStorage).filter((k) => k.startsWith("tenant_id_") && localStorage.getItem(k) === tenant_id);
    slugs.forEach((k) => localStorage.setItem(`login_of:${k.slice("tenant_id_".length)}`, id));
    if (slugs.length) AUTH_KEYS.forEach((k) => { const v = localStorage.getItem(k); if (v) localStorage.setItem(`${k}:${id}`, v); });
  } catch { /* unreadable: sign in again */ }
  AUTH_KEYS.forEach((k) => localStorage.removeItem(k));
}
