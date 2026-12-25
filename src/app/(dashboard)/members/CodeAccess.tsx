// Members → Code access: which GitHub repos a member can open. GitHub is read live on every load.
// Backend: services/code_access.py (tokens, invitations) and routers/sa_members.py (/code-access).

"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Loader2, Lock, LockOpen } from "lucide-react";
import { toast } from "sonner";
import { membersApi } from "@/lib/api";

type Level = "view" | "edit";
interface Repo {
  key: string; label: string; repo: string; branch: string; effect: string;
  connected: boolean; error: string | null; locked: boolean; view_allowed: boolean;
}
interface Access { level: Level | "admin"; status: "active" | "invited" | "expired" }
interface CodeAccessData { repos: Repo[]; members: Record<string, { username: string; access: Record<string, Access> }> }

const STATUS = {
  active: { text: "Has access", cls: "text-green-700" },
  invited: { text: "Invited, not accepted yet", cls: "text-amber-700" },
  expired: { text: "Invitation expired, save to send again", cls: "text-red-700" },
};

const useCodeAccess = () =>
  useQuery({ queryKey: ["code-access"], queryFn: async () => (await membersApi.codeAccess()).data as CodeAccessData });

/** One line per repo: is GitHub connected, and is the live branch locked. */
export function CodeAccessSetup() {
  const { data } = useCodeAccess();
  if (!data || data.repos.every((r) => r.connected && r.locked)) return null;
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 mb-4 space-y-3 text-sm text-slate-700">
      <h2 className="font-semibold text-amber-900">Code access: finish the GitHub setup</h2>
      <ul className="space-y-2">
        {data.repos.map((r) => (
          <li key={r.key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-medium w-20">{r.label}</span>
            {!r.connected ? <span className="text-red-700">{r.error}</span> : r.locked ? (
              <span className="inline-flex items-center gap-1 text-green-700"><Lock className="w-3.5 h-3.5" /> Connected, {r.branch} is locked</span>
            ) : (
              <>
                <span className="inline-flex items-center gap-1 text-red-700">
                  <LockOpen className="w-3.5 h-3.5 shrink-0" /> {r.branch} is not locked: anyone with Edit can push without your approval, and that {r.effect}
                </span>
                <a href={`https://github.com/${r.repo}/settings/rules`} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-600 hover:underline">
                  Lock it on GitHub <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </>
            )}
          </li>
        ))}
      </ul>
      {data.repos.some((r) => !r.connected) && (
        <p>
          To connect: on GitHub open Settings, Developer settings, Fine-grained tokens. Pick the owner of the repos, choose only
          these repos, and give the repository permission <b>Administration: Read and write</b>. Save the token on Render as{" "}
          <code>GITHUB_ACCESS_TOKEN</code>. A repo on a personal account needs its own token, saved as <code>GITHUB_ACCESS_TOKEN_APP</code>.
        </p>
      )}
      {data.repos.some((r) => r.connected && !r.locked) && (
        <p>
          To lock: New branch ruleset, set it to Active, target the branch above, turn on <b>Require a pull request before merging</b>{" "}
          with 1 approval, and put only Repository admin in the bypass list. Private repos need a paid GitHub plan for this.
        </p>
      )}
    </div>
  );
}

export function CodeAccess({ memberId, name, active }: { memberId: string; name: string; active: boolean }) {
  const { data, isLoading, isError } = useCodeAccess();
  const mine = data?.members[memberId];
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Code access (GitHub)</p>
      {isLoading ? <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
        : isError || !data ? <p className="text-xs text-red-600">Could not load the code access.</p>
        : data.repos.every((r) => !r.connected) ? <p className="text-xs text-slate-500">GitHub is not connected yet. See the setup note at the top.</p>
        // key: start again from what GitHub says after every save
        : <Editor key={JSON.stringify(mine)} repos={data.repos} username={mine?.username ?? ""} access={mine?.access ?? {}}
            memberId={memberId} name={name} active={active} />}
    </div>
  );
}

function Editor({ repos, username, access, memberId, name, active }: {
  repos: Repo[]; username: string; access: Record<string, Access>; memberId: string; name: string; active: boolean;
}) {
  const qc = useQueryClient();
  const saved = Object.fromEntries(Object.entries(access).map(([k, a]) => [k, a.level])) as Record<string, Level>;
  const [login, setLogin] = useState(username);
  const [want, setWant] = useState(saved);
  const [busy, setBusy] = useState(false);
  const changed = login.trim() !== username || repos.some((r) => want[r.key] !== saved[r.key])
    || Object.values(access).some((a) => a.status === "expired");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const open = repos.filter((r) => want[r.key] === "edit" && saved[r.key] !== "edit" && !r.locked);
    if (open.length && !confirm(open.map((r) => `${r.label}: ${r.branch} is not locked. ${name} can push without your approval, and that ${r.effect}.`).join("\n") + "\n\nGive access anyway?")) return;
    setBusy(true);
    try {
      await membersApi.setCodeAccess(memberId, { username: login.trim(), access: want });
      toast.success(`Code access saved for ${name}. New repos need the invitation accepted from their GitHub email.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Could not save the code access", { duration: 15000 });
    } finally {
      setBusy(false);
      qc.invalidateQueries({ queryKey: ["code-access"] });
    }
  };

  return (
    <form onSubmit={save} className="flex flex-wrap items-start gap-2">
      <input value={login} onChange={(e) => setLogin(e.target.value)} placeholder="GitHub username" aria-label={`GitHub username of ${name}`}
        autoComplete="off" maxLength={100}
        className="h-9 w-44 rounded-lg bg-white border border-slate-200 px-3 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500" />
      {repos.map((r) => (
        <div key={r.key}>
          <label className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-sm ${want[r.key] ? "border-indigo-300 bg-indigo-50 text-indigo-900" : "border-slate-200 bg-white text-slate-500"}`}>
            {r.label}
            <select value={want[r.key] || ""} disabled={!r.connected || !active} aria-label={`${r.label} code access`}
              onChange={(e) => { const next = { ...want }; if (e.target.value) next[r.key] = e.target.value as Level; else delete next[r.key]; setWant(next); }}
              className="bg-transparent text-xs font-medium focus:outline-none disabled:opacity-50">
              <option value="">No access</option>
              {r.view_allowed && <option value="view">View</option>}
              <option value="edit">Edit</option>
            </select>
          </label>
          {access[r.key] && <p className={`mt-1 px-1 text-xs ${STATUS[access[r.key].status].cls}`}>{STATUS[access[r.key].status].text}</p>}
          {!r.connected && <p className="mt-1 px-1 text-xs text-slate-500">Not connected</p>}
        </div>
      ))}
      <button type="submit" disabled={!changed || busy || !active}
        className="inline-flex h-9 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Save code access
      </button>
    </form>
  );
}
