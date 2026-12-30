"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import {
  Plus,
  Megaphone,
  AlertCircle,
  Calendar,
  Users,
  X,
  Clock,
  Send,
  Bell,
  Paperclip,
  Pencil,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import api, { API_BASE_URL } from "@/lib/api";
import { aiError, aiGenerate, useAiInfo } from "@/lib/ai";
import { classLabel } from "@/lib/classOrder";
import { moduleOn, useModules } from "@/lib/modules";
import { useAuthStore } from "@/store/authStore";
import { useModal } from "@/components/shared/useModal";

// A photo or PDF on a notice. url is a signed link that expires, relative to the API host.
interface Attachment {
  path: string;
  name: string;
  type: "jpg" | "pdf";
  url: string;
}

const MAX_FILES = 5; // same limit as the backend

interface Notice {
  id: string;
  title: string;
  content: string;
  notice_type: "general" | "urgent" | "event" | "holiday";
  audience: "all" | "staff" | "students" | "parents";
  publish_date: string;
  created_at: string;
  creator_name: string;
  attachments: Attachment[];
  sent_to: string | null; // class notice: "5" or "5-A"
  can_delete: boolean; // also: may correct it
}

interface SchoolClass { id: string; name: string; sections?: { id: string; name: string }[] }

const AUDIENCE: Record<string, string> = { all: "Everyone", staff: "Staff", parents: "Parents", students: "Students" };
const sentTo = (n: Notice) => (n.sent_to ? classLabel(n.sent_to) : AUDIENCE[n.audience] || n.audience);

const localToday = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
const later = (d?: string) => !!d && d.slice(0, 10) > localToday();
const niceDay = (d: string) => new Date(`${d.slice(0, 10)}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function NoticesPage() {
  const params = useParams();
  const slug = params.slug as string;

  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [pages, setPages] = useState({ shown: 1, all: 1 }); // the server gives 30 at a time
  const [full, setFull] = useState<string[]>([]); // notices opened to read the whole text
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const box = useModal(() => close(), isModalOpen);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [noticeType, setNoticeType] = useState("general");
  const [audience, setAudience] = useState("all"); // or "class": chosen classes or sections
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [picked, setPicked] = useState<string[]>([]); // "class" or "class/section"
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p.filter((x) => !x.startsWith(`${k}/`)), k]));
  const [day, setDay] = useState(""); // "" = now
  const [editing, setEditing] = useState<Notice | null>(null);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);

  // "Write with AI": turns the points typed in the message box into a title and a message
  const role = useAuthStore((s) => s.user?.role); // office logins have no AI access
  const { data: modules } = useModules();
  const { data: ai } = useAiInfo(role === "SCHOOL_ADMIN" && !!modules && moduleOn(modules, "ai_tools"));
  const aiOn = !!ai?.connected && ai.tools.some((t) => t.key === "notice");
  const [language, setLanguage] = useState("english");
  const [writing, setWriting] = useState(false);
  const [points, setPoints] = useState<string | null>(null); // what was typed before the AI rewrote it
  const writeWithAi = async () => {
    setWriting(true);
    try {
      const d = await aiGenerate({ tool: "notice", text: content, options: { audience: audience === "class" ? "parents" : audience, language } });
      setPoints(content);
      if (d.heading) setTitle(d.heading);
      setContent(d.body || d.output);
    } catch (e) {
      toast.error(aiError(e, "Could not write the notice. Please try again."));
    } finally {
      setWriting(false);
    }
  };

  const fetchNotices = async (page = 1) => {
    try {
      if (page === 1) setLoading(true);
      const res = await api.get("/notices/", { params: { page } });
      const items: Notice[] = res.data?.items || [];
      setNotices((old) => (page === 1 ? items : [...old, ...items.filter((n) => !old.some((o) => o.id === n.id))]));
      setPages({ shown: page, all: res.data?.total_pages || 1 });
      setFailed(false);
    } catch {
      if (page === 1) setFailed(true);
      toast.error("Could not load the notices");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotices();
  }, [slug]);

  const close = () => {
    if (submitting) return;
    const typed = editing ? title !== editing.title || content !== editing.content : title.trim() || content.trim() || files.length;
    if (typed && !confirm("This message is not sent yet. Close and lose it?")) return;
    setIsModalOpen(false);
  };

  const openForm = (n?: Notice) => {
    setEditing(n || null);
    setTitle(n?.title || "");
    setContent(n?.content || "");
    setNoticeType(n?.notice_type || "general");
    setAudience("all");
    setPicked([]);
    setDay("");
    setFiles(n?.attachments || []);
    setPoints(null);
    setIsModalOpen(true);
    if (!n && !classes.length) {
      api.get("/classes").then((r) => {
        const d = r.data?.data ?? r.data;
        setClasses(Array.isArray(d) ? d : d?.items || []);
      }).catch(() => toast.error("Could not load the classes"));
    }
  };

  const remove = async (n: Notice) => {
    if (!confirm(`Delete "${n.title}"? ${later(n.publish_date) ? "It will not be sent." : "It disappears from every app and from this page. A notification that already reached a phone cannot be called back."}`)) return;
    try {
      await api.delete(`/notices/${n.id}`);
      toast.success("Notice deleted.");
      await fetchNotices();
    } catch (error: any) {
      const detail = error?.response?.data?.detail || error?.response?.data?.error?.message;
      toast.error(typeof detail === "string" ? detail : "Could not delete the notice");
    }
  };

  const attach = async (picked: File[]) => {
    const room = MAX_FILES - files.length;
    if (picked.length > room) toast.error(`You can attach up to ${MAX_FILES} files.`);
    setUploading(true);
    try {
      for (const file of picked.slice(0, room)) {
        const form = new FormData();
        form.append("file", file);
        const res = await api.post("/notices/attachments", form, {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: 120000,
        });
        setFiles((prev) => [...prev, res.data.data]);
      }
    } catch (error: any) {
      const detail = error?.response?.data?.detail || error?.response?.data?.error?.message;
      toast.error(typeof detail === "string" ? detail : "Could not attach the file. Try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      toast.error("Title and message content are required.");
      return;
    }
    if (!editing && audience === "class" && !picked.length) {
      toast.error("Please pick the classes.");
      return;
    }

    try {
      setSubmitting(true);
      const body = { title: title.trim(), content: content.trim(), notice_type: noticeType, attachments: files };
      if (editing) await api.patch(`/notices/${editing.id}`, body);
      else await api.post("/notices/", {
        ...body,
        ...(audience === "class" ? { audience: "parents", targets: picked.map((k) => ({ class_id: k.split("/")[0], section_id: k.split("/")[1] || null })) } : { audience }),
        ...(later(day) ? { publish_date: day } : {}),
      });

      toast.success(editing ? "Notice corrected." : later(day) ? `Saved. It goes out on ${niceDay(day)}.` : "Notice sent.");
      setIsModalOpen(false);
      await fetchNotices();
    } catch (error: any) {
      console.error("Failed to create notice:", error);
      const detail =
        error?.response?.data?.detail ||
        error?.response?.data?.error?.message ||
        "Failed to send notice";
      toast.error(typeof detail === "string" ? detail : "Failed to send notice");
    } finally {
      setSubmitting(false);
    }
  };

  const getNoticeIcon = (type: string) => {
    switch (type) {
      case "urgent":
        return <AlertCircle className="w-4 h-4" />;
      case "event":
        return <Calendar className="w-4 h-4" />;
      case "holiday":
        return <Clock className="w-4 h-4" />;
      default:
        return <Megaphone className="w-4 h-4" />;
    }
  };

  const getNoticeBadgeClass = (type: string) => {
    switch (type) {
      case "urgent":
        return "bg-red-500/15 text-red-700 border-red-500/30";
      case "event":
        return "bg-indigo-500/15 text-indigo-700 border-indigo-500/30";
      case "holiday":
        return "bg-emerald-500/15 text-emerald-700 border-emerald-500/30";
      default:
        return "bg-indigo-500/15 text-indigo-700 border-indigo-500/30";
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile">
            <Bell className="h-6 w-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">
              Communications
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Broadcast notices & events to staff, parents, and students
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-all"
        >
          <Plus className="w-4 h-4" />
          New Message
        </button>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-24">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-indigo-500/30 border-t-indigo-500" />
        </div>
      ) : failed ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-6 py-12 text-center text-sm text-red-700">
          <p>Could not load the notices.</p>
          <button type="button" onClick={() => fetchNotices()} className="mt-3 rounded-xl border border-red-200 bg-white px-4 py-2 font-semibold hover:bg-red-50">Try again</button>
        </div>
      ) : notices.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white backdrop-blur-sm px-6 py-20 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/10 border border-indigo-500/20">
            <Megaphone className="h-8 w-8 text-indigo-700" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">No notices yet</h3>
          <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
            Send your first school announcement. Teachers and parents will see it on their apps.
          </p>
          <button
            type="button"
            onClick={() => openForm()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            Create Notice
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {notices.map((notice) => (
            <div
              key={notice.id}
              className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-black/20 hover:border-indigo-500/40 hover:bg-white transition-all"
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${getNoticeBadgeClass(
                    notice.notice_type
                  )}`}
                >
                  {getNoticeIcon(notice.notice_type)}
                  {notice.notice_type}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700">
                  <Users className="w-3 h-3" />
                  {sentTo(notice)}
                </span>
              </div>

              <h3 className="text-base font-bold text-foreground leading-snug line-clamp-2 wrap-anywhere mb-2 group-hover:text-indigo-700 transition-colors">
                {notice.title}
              </h3>
              <p className={`text-sm text-slate-500 leading-relaxed whitespace-pre-line wrap-anywhere flex-1 mb-5 ${full.includes(notice.id) ? "" : "line-clamp-3"}`}>
                {notice.content}
              </p>
              {(notice.content.length > 120 || notice.content.split("\n").length > 3) && (
                <button type="button" aria-expanded={full.includes(notice.id)} className="-mt-3 mb-4 self-start text-sm font-medium text-indigo-700 hover:underline"
                  onClick={() => setFull((x) => (x.includes(notice.id) ? x.filter((i) => i !== notice.id) : [...x, notice.id]))}>
                  {full.includes(notice.id) ? "Show less" : "Read all"}
                </button>
              )}
              {notice.attachments?.length > 0 && (
                <ul className="mb-4 space-y-1.5">
                  {notice.attachments.map((a) => (
                    <li key={a.path}>
                      <a
                        href={`${API_BASE_URL.replace("/api/v1", "")}${a.url}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline"
                      >
                        <Paperclip className="h-4 w-4 shrink-0" />
                        <span className="truncate">{a.name}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-auto flex items-center justify-between border-t border-slate-200 pt-4 text-xs text-slate-500">
                <span className="font-medium text-slate-500">{notice.creator_name || "Admin"}</span>
                <span>
                  {later(notice.publish_date)
                    ? <b className="text-amber-700">Goes out on {niceDay(notice.publish_date)}</b>
                    : notice.publish_date ? niceDay(notice.publish_date) : "—"}
                </span>
              </div>
              {notice.can_delete && (
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => openForm(notice)} aria-label={`Edit ${notice.title}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button type="button" onClick={() => remove(notice)} aria-label={`Delete ${notice.title}`} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50">
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {!loading && !failed && pages.shown < pages.all && (
        <div className="mt-6 text-center">
          <button type="button" onClick={() => fetchNotices(pages.shown + 1)} className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Show older notices</button>
        </div>
      )}

      {/* Modal */}
      {isModalOpen && (
        <div ref={box} role="dialog" aria-modal="true" aria-label="Message" className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={close}
          />
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-black/50">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-500/30">
                  <Send className="h-5 w-5 text-indigo-700" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-foreground">{editing ? "Correct the notice" : "Broadcast Message"}</h2>
                  <p className="text-xs text-slate-500">{editing ? later(editing.publish_date) ? `To: ${sentTo(editing)}. Goes out on ${niceDay(editing.publish_date)}. To change the day or the people, delete it and write it again.` : `Sent to: ${sentTo(editing)}. No new notification is sent. For other people, send a new notice.` : "Send to school audience"}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={submitting}
                onClick={close}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-foreground transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNotice}>
              <div className="space-y-4 px-5 py-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Message Type
                    </label>
                    <select
                      aria-label="Message type"
                      value={noticeType}
                      onChange={(e) => setNoticeType(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-foreground outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
                    >
                      <option value="general">General Info</option>
                      <option value="urgent">Urgent Alert</option>
                      <option value="event">Event / Program</option>
                      <option value="holiday">Holiday Notice</option>
                    </select>
                  </div>
                  {!editing && <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Send To
                    </label>
                    <select
                      aria-label="Send to"
                      value={audience}
                      onChange={(e) => setAudience(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-foreground outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
                    >
                      <option value="all">Everyone</option>
                      <option value="staff">Only Staff & Teachers</option>
                      <option value="parents">Only Parents</option>
                      <option value="students">Only Students</option>
                      <option value="class">Chosen classes or sections</option>
                    </select>
                  </div>}
                  {!editing && (
                    <div className="space-y-1.5">
                      <label htmlFor="notice-day" className="text-xs font-semibold uppercase tracking-wide text-slate-500">Send On</label>
                      <input id="notice-day" type="date" min={localToday()} value={day} onChange={(e) => setDay(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-foreground outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30" />
                      <p className="text-xs text-slate-500">{later(day) ? "Goes out on this day after 7 am." : "Empty: now."}</p>
                    </div>
                  )}
                  {!editing && audience === "class" && (
                    <fieldset className="sm:col-span-2">
                      <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Classes</legend>
                      <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3">
                        {classes.map((c) => (
                          <div key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
                            <label className="flex min-w-28 items-center gap-2 font-medium">
                              <input type="checkbox" className="accent-indigo-600" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} /> {classLabel(c.name)}
                            </label>
                            {(c.sections?.length || 0) > 1 && !picked.includes(c.id) && c.sections!.map((x) => (
                              <label key={x.id} className="flex items-center gap-1.5">
                                <input type="checkbox" className="accent-indigo-600" checked={picked.includes(`${c.id}/${x.id}`)} onChange={() => toggle(`${c.id}/${x.id}`)} /> {c.name}-{x.name}
                              </label>
                            ))}
                          </div>
                        ))}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500">Only the students and parents of these classes see it and get the notification.</p>
                    </fieldset>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Title / Subject
                  </label>
                  <input
                    type="text"
                    required
                    aria-label="Title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Staff meeting tomorrow at 9 AM"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-foreground placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Detailed Message
                  </label>
                  <textarea
                    required
                    rows={5}
                    aria-label="Detailed message"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    readOnly={writing}
                    placeholder={aiOn ? "Write the full announcement, or a few points and press Write with AI" : "Write the full announcement..."}
                    className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-foreground placeholder:text-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/30"
                  />
                  {aiOn && (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={writeWithAi} disabled={writing || submitting || content.trim().length < 5}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50">
                          <Sparkles className="h-4 w-4" /> {writing ? "Writing…" : "Write with AI"}
                        </button>
                        <select aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-700">
                          <option value="english">English</option><option value="hindi">Hindi</option><option value="hinglish">Hinglish</option>
                        </select>
                        {points !== null && !writing && <button type="button" onClick={() => { setContent(points); setPoints(null); }} className="text-sm font-medium text-slate-600 underline">Bring back my points</button>}
                      </div>
                      <p className="text-xs text-slate-500">Check it and fill any blank before you send. Do not write names or phone numbers of students: this text goes to the AI company.</p>
                    </>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Photos or PDF (optional)</p>
                  <label className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-indigo-500 ${uploading || files.length >= MAX_FILES ? "pointer-events-none opacity-60" : ""}`}>
                    <Paperclip className="h-4 w-4" />
                    {uploading ? "Uploading..." : "Attach file"}
                    <input
                      type="file"
                      multiple
                      accept="application/pdf,image/jpeg,image/png"
                      disabled={uploading || files.length >= MAX_FILES}
                      onChange={(e) => {
                        const picked = Array.from(e.target.files || []);
                        e.target.value = "";
                        attach(picked);
                      }}
                      className="sr-only"
                    />
                  </label>
                  <p className="text-xs text-slate-500">
                    {`Up to ${MAX_FILES} files, 10 MB each.`}
                  </p>
                  {files.map((f) => (
                    <div key={f.path} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
                      <Paperclip className="h-4 w-4 shrink-0" />
                      <span className="flex-1 truncate">{f.name}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${f.name}`}
                        onClick={() => setFiles((prev) => prev.filter((x) => x.path !== f.path))}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-white px-5 py-4">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={close}
                  className="rounded-xl border border-slate-200 bg-transparent px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploading || writing}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-white" />
                      {editing ? "Saving..." : "Sending..."}
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      {editing ? "Save changes" : "Send Broadcast"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}