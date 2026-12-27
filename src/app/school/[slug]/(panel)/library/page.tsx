"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { BellRing, ClipboardPaste, LibraryBig, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import api, { staffApi } from "@/lib/api";
import { StudentQuickSearch, type Hit } from "@/components/school/StudentQuickSearch";

interface Book { id: string; title: string; author: string; book_no: string; shelf: string; copies: number; out: number }
interface Books { books: Book[]; total: number; per_page: number; summary: { titles: number; copies: number; out: number; late: number } }
interface Issue {
  id: string; title: string; book_no: string; name: string; class_section: string; student: boolean; issued_on: string; due_on: string;
  returned_on: string | null; lost: boolean; fine: number; reminded_on: string | null;
}
type Show = "out" | "late" | "returned";
type Form = { title: string; author: string; book_no: string; shelf: string; copies: string };

const FIELD = "mt-1 w-full rounded-xl bg-white border border-slate-300 px-3 py-2 text-sm text-foreground placeholder:text-slate-500 focus:outline-none focus:border-indigo-500";
const LABEL = "block text-xs font-semibold text-slate-600";
const PRIMARY = "inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40";
const PLAIN = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const CARD = "rounded-2xl border border-slate-200 bg-white";
const EMPTY: Form = { title: "", author: "", book_no: "", shelf: "", copies: "1" };

const day = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const plusDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const why = (e: any, fallback: string) => {
  const r = e?.response?.data;
  return r?.error?.message || (typeof r?.detail === "string" ? r.detail : fallback);
};

/** Rows copied from Excel: title, author, book number, shelf, copies. */
function readRows(text: string) {
  return text.split(/\r?\n/).map((l) => l.split("\t").map((c) => c.trim())).filter((c) => c[0] && c[0].toLowerCase() !== "title")
    .map(([title, author = "", book_no = "", shelf = "", copies = ""]) => ({ title, author, book_no, shelf, copies: copies ? Number(copies) : 1 }));
}

function BookForm({ book, onDone, onClose }: { book: Book | null; onDone: () => void; onClose: () => void }) {
  const [f, setF] = useState<Form>(book ? { ...book, copies: String(book.copies) } : EMPTY);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { title, author, book_no, shelf, copies } = f;
    const body = { title, author, book_no, shelf, copies: Number(copies) };
    try {
      setSaving(true);
      await (book ? api.put(`/library/books/${book.id}`, body) : api.post("/library/books", body));
      toast.success(book ? "Book saved" : "Book added");
      onDone();
    } catch (err) {
      toast.error(why(err, "Could not save the book"));
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} className={`${CARD} mb-6 p-5`}>
      <h2 className="text-base font-bold text-foreground">{book ? "Change book" : "Add a book"}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <label className={`${LABEL} lg:col-span-2`}>Title<input required maxLength={200} value={f.title} onChange={set("title")} className={FIELD} /></label>
        <label className={LABEL}>Author (optional)<input maxLength={150} value={f.author} onChange={set("author")} className={FIELD} /></label>
        <label className={LABEL}>Book number (optional)<input maxLength={40} value={f.book_no} onChange={set("book_no")} className={FIELD} /></label>
        <label className={LABEL}>Shelf (optional)<input maxLength={50} value={f.shelf} onChange={set("shelf")} className={FIELD} /></label>
        <label className={LABEL}>Copies<input required type="number" min={1} max={1000} value={f.copies} onChange={set("copies")} className={FIELD} /></label>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={saving} className={PRIMARY}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} Save</button>
        <button type="button" onClick={onClose} className={PLAIN}>Close</button>
      </div>
    </form>
  );
}

function PasteForm({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const rows = readRows(text);
  const wrong = rows.find((r) => !Number.isInteger(r.copies) || r.copies < 1 || r.copies > 1000);
  const save = async () => {
    try {
      setSaving(true);
      await api.post("/library/books/many", { books: rows });
      toast.success(`${rows.length} book${rows.length === 1 ? "" : "s"} added`);
      onDone();
    } catch (err) {
      toast.error(why(err, "Could not add the books"));
      setSaving(false);
    }
  };
  return (
    <div className={`${CARD} mb-6 p-5`}>
      <h2 className="text-base font-bold text-foreground">Add many books from Excel</h2>
      <label className={`${LABEL} mt-2`}>
        Copy the rows in Excel and paste them here. Columns in this order: Title, Author, Book number, Shelf, Copies. Only the title is needed.
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} className={`${FIELD} font-mono`} />
      </label>
      <p role="status" className={`mt-2 text-xs ${wrong || rows.length > 1000 ? "text-rose-700" : "text-slate-500"}`}>
        {wrong ? `“${wrong.title}”: the number of copies must be from 1 to 1000.`
          : rows.length > 1000 ? "Up to 1000 books at a time."
          : `${rows.length} book${rows.length === 1 ? "" : "s"} found${rows.length ? `. First: ${rows[0].title}` : ""}`}
      </p>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={save} disabled={saving || !rows.length || !!wrong || rows.length > 1000} className={PRIMARY}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Add books
        </button>
        <button type="button" onClick={onClose} className={PLAIN}>Close</button>
      </div>
    </div>
  );
}

function GiveForm({ book, slug, onDone, onClose }: { book: Book; slug: string; onDone: () => void; onClose: () => void }) {
  const [to, setTo] = useState<"student" | "staff">("student");
  const [student, setStudent] = useState<Hit | null>(null);
  const [staff, setStaff] = useState<{ id: string; full_name: string }[] | null>(null);
  const [staffId, setStaffId] = useState("");
  const [due, setDue] = useState(plusDays(14));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (to !== "staff" || staff) return;
    // shortcut: the first 200 staff; add a search box when a school has more
    staffApi.list(1, 200).then((r) => setStaff(r.data.items.filter((s: { status: string }) => ["active", "on_leave"].includes(s.status.toLowerCase()))))
      .catch(() => { toast.error("Could not load the staff"); setTo("student"); });
  }, [to, staff]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (to === "student" && !student) return void toast.error("Choose the student first");
    try {
      setSaving(true);
      const r = await api.post("/library/issues", { book_id: book.id, due_on: due, ...(to === "student" ? { student_id: student!.id } : { staff_id: staffId }) });
      toast.success(r.data.message);
      onDone();
    } catch (err) {
      toast.error(why(err, "Could not give the book"));
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} className={`${CARD} mb-6 p-5`}>
      <h2 className="text-base font-bold text-foreground">Give “{book.title}”</h2>
      <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end">
        <label className={`${LABEL} md:w-36`}>To
          <select value={to} onChange={(e) => setTo(e.target.value as "student" | "staff")} className={FIELD}><option value="student">Student</option><option value="staff">Staff</option></select>
        </label>
        {to === "staff" ? (
          <label className={`${LABEL} md:w-72`}>Staff member
            <select required value={staffId} onChange={(e) => setStaffId(e.target.value)} className={FIELD}>
              <option value="">{staff ? "Choose" : "Loading…"}</option>
              {staff?.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
          </label>
        ) : student ? (
          <p className="flex flex-wrap items-center gap-2 pb-2 text-sm text-foreground">
            <span className="font-semibold">{student.full_name}</span>
            <span className="text-slate-500">{student.class_section || "No class"} · Adm. {student.admission_number}</span>
            <button type="button" onClick={() => setStudent(null)} className="font-semibold text-indigo-700 hover:underline">Change</button>
          </p>
        ) : <StudentQuickSearch slug={slug} onPick={setStudent} />}
        <label className={`${LABEL} md:w-48`}>Give back by
          <input required type="date" min={plusDays(0)} max={plusDays(365)} value={due} onChange={(e) => setDue(e.target.value)} className={FIELD} />
        </label>
        <button type="submit" disabled={saving} className={PRIMARY}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} Give</button>
        <button type="button" onClick={onClose} className={PLAIN}>Close</button>
      </div>
    </form>
  );
}

function ReturnForm({ issue, onDone, onClose }: { issue: Issue; onDone: () => void; onClose: () => void }) {
  const [lost, setLost] = useState(false);
  const [fine, setFine] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post(`/library/issues/${issue.id}/return`, { lost, fine: fine || 0 });
      toast.success(Number(fine) ? "Saved. The fine is in the student's fees." : lost ? "Marked as lost" : "Book is back");
      onDone();
    } catch (err) {
      toast.error(why(err, "Could not save"));
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} className="mt-3 flex w-full flex-col gap-4 border-t border-slate-200 pt-4 md:flex-row md:items-end">
      <label className="flex items-center gap-2 pb-2 text-sm text-foreground">
        <input type="checkbox" checked={lost} onChange={(e) => setLost(e.target.checked)} className="h-4 w-4" /> The book is lost
      </label>
      {issue.student && (
        <label className={`${LABEL} md:w-56`}>Fine ₹ (optional, added to the fees)
          <input type="number" min={0} max={100000} step="0.01" value={fine} onChange={(e) => setFine(e.target.value)} className={FIELD} />
        </label>
      )}
      <button type="submit" disabled={saving} className={PRIMARY}>{saving && <Loader2 className="h-4 w-4 animate-spin" />} {lost ? "Save as lost" : "Take back"}</button>
      <button type="button" onClick={onClose} className={PLAIN}>Close</button>
    </form>
  );
}

export default function LibraryPage() {
  const { slug } = useParams<{ slug: string }>();
  const [tab, setTab] = useState<"books" | Show>("books");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [books, setBooks] = useState<Books | null>(null);
  const [issues, setIssues] = useState<{ today: string; data: Issue[]; more: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<{ kind: "add" | "paste" } | { kind: "edit" | "give"; book: Book } | { kind: "back"; id: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setTerm(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async (live: () => boolean = () => true) => {
    setFailed(false);
    try {
      // The counts at the top come with the books, so they are asked for on every tab
      const [b, i] = await Promise.all([
        api.get("/library/books", { params: { q: tab === "books" ? term : "", page: tab === "books" ? page : 1 } }),
        tab === "books" ? null : api.get("/library/issues", { params: { show: tab, q: term, page } }),
      ]);
      if (!live()) return;
      setBooks(b.data.data);
      setIssues(i ? i.data : null);
    } catch {
      if (live()) setFailed(true);
    }
  }, [tab, term, page]);
  useEffect(() => {
    let on = true;
    load(() => on);
    return () => { on = false; };
  }, [load]);

  const done = () => { setOpen(null); load(); };
  const pick = (t: "books" | Show) => { setTab(t); setPage(1); setOpen(null); setIssues(null); };
  const remove = async (b: Book) => {
    if (!confirm(`Remove “${b.title}” from the library?`)) return;
    try {
      await api.delete(`/library/books/${b.id}`);
      toast.success("Book removed");
    } catch (e) {
      toast.error(why(e, "Could not remove the book"));
    }
    load();
  };
  const undo = async (i: Issue) => {
    if (!confirm(`${i.name} still has “${i.title}”? It goes back to the given out list${i.fine ? `, and the fine of ₹${i.fine} is taken away` : ""}.`)) return;
    try {
      setBusy(true);
      await api.post(`/library/issues/${i.id}/undo`);
      toast.success("Back in the given out list");
    } catch (e) {
      toast.error(why(e, "Could not undo"));
    } finally {
      setBusy(false);
    }
    load();
  };
  const remind = async () => {
    try {
      setBusy(true);
      const n = (await api.post("/library/remind")).data.people;
      toast.success(n ? `Reminder sent to ${n} ${n === 1 ? "person" : "people"} in the app` : "Everybody was already reminded today");
    } catch (e) {
      toast.error(why(e, "Could not send the reminder"));
    } finally {
      setBusy(false);
    }
  };

  const s = books?.summary;
  const pages = books ? Math.max(1, Math.ceil(books.total / books.per_page)) : 1;
  const more = tab === "books" ? page < pages : !!issues?.more;
  const loading = !books || (tab !== "books" && !issues);
  const TABS: [typeof tab, string][] = [["books", "Books"], ["out", `Given out${s ? ` (${s.out})` : ""}`], ["late", `Late${s ? ` (${s.late})` : ""}`], ["returned", "Taken back"]];

  return (
    <div className="max-w-7xl mx-auto">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-12 w-12 items-center justify-center rounded-xl mod-tile"><LibraryBig className="h-6 w-6 text-indigo-600" /></div>
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-foreground">Library</h1>
            <p className="mt-1 text-sm text-slate-500">{s ? `${s.titles} titles, ${s.copies} copies, ${s.out} given out` : "Books, and who has them"}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab === "late" && !!s?.late && (
            <button type="button" onClick={remind} disabled={busy} className={PLAIN}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />} Remind all</button>
          )}
          <button type="button" onClick={() => { pick("books"); setOpen({ kind: "paste" }); }} className={PLAIN}><ClipboardPaste className="h-4 w-4" /> From Excel</button>
          <button type="button" onClick={() => { pick("books"); setOpen({ kind: "add" }); }} className={PRIMARY}><Plus className="h-4 w-4" /> Add book</button>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          {TABS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => pick(k)} className={tab === k ? PRIMARY : PLAIN}>{label}</button>
          ))}
        </div>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" maxLength={100}
          placeholder={tab === "books" ? "Title, author or book number" : "Person, title or book number"}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-foreground focus:outline-none focus:border-indigo-500 md:w-72" />
      </div>

      {open?.kind === "add" && <BookForm key="add" book={null} onDone={done} onClose={() => setOpen(null)} />}
      {open?.kind === "paste" && <PasteForm onDone={done} onClose={() => setOpen(null)} />}
      {open?.kind === "edit" && <BookForm key={open.book.id} book={open.book} onDone={done} onClose={() => setOpen(null)} />}
      {open?.kind === "give" && <GiveForm key={open.book.id} book={open.book} slug={slug} onDone={done} onClose={() => setOpen(null)} />}

      {failed ? (
        <div className={`${CARD} px-6 py-16 text-center`}>
          <p className="text-sm text-slate-600">Could not load the library.</p>
          <button type="button" onClick={() => load()} className={`${PLAIN} mt-3`}>Try again</button>
        </div>
      ) : loading ? (
        <div className="flex justify-center py-24"><Loader2 className="h-8 w-8 animate-spin text-indigo-600" aria-label="Loading" /></div>
      ) : tab === "books" ? (
        !books!.books.length ? (
          <div className={`${CARD} px-6 py-20 text-center`}>
            <h3 className="text-lg font-semibold text-foreground">{term ? "No book found" : "No books yet"}</h3>
            <p className="mt-2 text-sm text-slate-500">{term ? "Try another word." : "Add books one by one, or paste the whole list from Excel."}</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {books!.books.map((b) => (
              <li key={b.id} className={`${CARD} flex flex-col gap-3 p-4 md:flex-row md:items-center`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-foreground">{b.title}</p>
                  <p className="mt-1 text-xs text-slate-500">{[b.author, b.book_no && `No. ${b.book_no}`, b.shelf && `Shelf ${b.shelf}`].filter(Boolean).join(" · ")}</p>
                </div>
                <p className={`text-sm md:w-40 ${b.out >= b.copies ? "font-semibold text-amber-700" : "text-slate-700"}`}>{b.copies - b.out} of {b.copies} in library</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={b.out >= b.copies} onClick={() => { setOpen({ kind: "give", book: b }); window.scrollTo({ top: 0, behavior: "smooth" }); }} className={PLAIN}>Give</button>
                  <button type="button" onClick={() => { setOpen({ kind: "edit", book: b }); window.scrollTo({ top: 0, behavior: "smooth" }); }} aria-label={`Change ${b.title}`} className={PLAIN}><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => remove(b)} aria-label={`Remove ${b.title}`} className={`${PLAIN} text-rose-700`}><Trash2 className="h-4 w-4" /></button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : !issues!.data.length ? (
        <div className={`${CARD} px-6 py-20 text-center`}>
          <h3 className="text-lg font-semibold text-foreground">{term ? "Nothing found" : tab === "late" ? "No book is late" : tab === "out" ? "No book is given out" : "Nothing taken back yet"}</h3>
        </div>
      ) : (
        <ul className="space-y-3">
          {issues!.data.map((i) => (
            <li key={i.id} className={`${CARD} flex flex-col gap-3 p-4 md:flex-row md:flex-wrap md:items-center`}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground">{i.name} <span className="font-normal text-slate-500">({i.class_section || "No class"})</span></p>
                <p className="mt-1 text-sm text-slate-700">{i.title}{i.book_no && ` · No. ${i.book_no}`}</p>
              </div>
              <p className="text-sm text-slate-700 md:w-64">
                Given {day(i.issued_on)}
                {i.returned_on
                  ? <span className="block">{i.lost ? "Lost" : "Taken back"} {day(i.returned_on)}{i.fine ? `, fine ₹${i.fine}` : ""}</span>
                  : <span className={`block ${i.due_on < issues!.today ? "font-semibold text-rose-700" : ""}`}>{i.due_on < issues!.today ? "Late, was due" : "Due"} {day(i.due_on)}</span>}
              </p>
              {!i.returned_on && !(open?.kind === "back" && open.id === i.id) && (
                <button type="button" onClick={() => setOpen({ kind: "back", id: i.id })} className={PLAIN}>Take back</button>
              )}
              {i.returned_on && <button type="button" disabled={busy} onClick={() => undo(i)} aria-label={`Undo ${i.title}, ${i.name}`} className={PLAIN}>Undo</button>}
              {open?.kind === "back" && open.id === i.id && <ReturnForm key={i.id} issue={i} onDone={done} onClose={() => setOpen(null)} />}
            </li>
          ))}
        </ul>
      )}

      {!loading && !failed && (page > 1 || more) && (
        <div className="mt-4 flex items-center justify-center gap-3">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className={PLAIN}>Back</button>
          <span className="text-sm text-slate-600">Page {page}{tab === "books" ? ` of ${pages}` : ""}</span>
          <button type="button" disabled={!more} onClick={() => setPage(page + 1)} className={PLAIN}>Next</button>
        </div>
      )}
    </div>
  );
}
