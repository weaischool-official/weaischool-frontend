// HTML for the Print & Certificates page: slips (receipts / certificates) laid out on paper of any size.

export interface School {
  school_name: string; address: string; city: string; state: string; pincode: string; phone: string; email: string;
  logo_url: string; affiliation_number: string; school_code: string; signature?: string; // the principal's, a data: address
}
export interface Receipt {
  receipt_no: string; paid_on: string; mode: string; reference: string; student_name: string; admission_number: string;
  roll_number: string; father_name: string; class_name: string; section_name: string; collected_by: string; total: number;
  items: { fee_name: string; label: string; amount: number }[];
}
export interface FeeSlip {
  student_id: string; student_name: string; admission_number: string; roll_number: string; father_name: string;
  class_name: string; section_name: string; total: number;
  items: { fee_name: string; label: string; year: string; due_date: string; amount: number }[];
}
export interface CertStudent {
  id: string; name: string; admission_number: string; roll_number: string; pen: string; date_of_birth: string;
  admission_date: string; gender: string; category: string; nationality: string; status: string;
  father_name: string; mother_name: string; address: string; class_name: string; section_name: string;
  admission_class: string; session: string; due: number; books?: string[];
  // filled by /print/students so nothing has to be typed
  religion?: string; mother_tongue?: string; class_level?: number | null; previous_school?: string; left_on?: string; leave_reason?: string;
  tc_no?: string; last_exam?: string; last_result?: string; last_percentage?: number | null; next_class?: string;
  working_days?: number | null; present_days?: number | null; subjects?: string;
}
export interface Paper { w: number; h: number; perPage: 1 | 2 | 4 }

export const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", cheque: "Cheque", bank_transfer: "Bank transfer", dd: "Demand draft", online: "Online" };
export const rupees = (n: number) => "₹" + (n || 0).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const niceDate = (d: string) => (d ? d.split("-").reverse().join("-") : "");
export const classOf = (s: { class_name: string; section_name: string }) => s.class_name + (s.section_name ? `-${s.section_name}` : "");

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
const BLANK = "______________"; // missing detail: a line to fill by hand

// ─── Dates in words (TC, date of birth certificate) ───
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen",
  "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const DAYS = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth",
  "Thirteenth", "Fourteenth", "Fifteenth", "Sixteenth", "Seventeenth", "Eighteenth", "Nineteenth", "Twentieth", "Twenty First", "Twenty Second",
  "Twenty Third", "Twenty Fourth", "Twenty Fifth", "Twenty Sixth", "Twenty Seventh", "Twenty Eighth", "Twenty Ninth", "Thirtieth", "Thirty First"];
const two = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim());
export function dateInWords(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const year = y < 2000 ? `Nineteen Hundred ${two(y % 100)}` : `Two Thousand ${two(y % 100)}`;
  return `${DAYS[d]} ${new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long" })} ${year}`.trim();
}

/** "TC/2026/009" + 1 -> "TC/2026/010"; no digits at the end = the same number for everyone */
export function nextNumber(start: string, add: number): string {
  return start.replace(/\d+$/, (n) => String(Number(n) + add).padStart(n.length, "0"));
}

// ─── Slips ───
function head(s: School): string {
  const lines = [
    [s.address, s.city, s.state, s.pincode].filter(Boolean).join(", "),
    [s.phone && `Ph: ${s.phone}`, s.email].filter(Boolean).join(" · "),
    [s.affiliation_number && `Affiliation no: ${s.affiliation_number}`, s.school_code && `School code: ${s.school_code}`].filter(Boolean).join(" · "),
  ].filter(Boolean);
  return `<div class="head">${s.logo_url ? `<img src="${esc(s.logo_url)}" alt="">` : ""}<div><h1>${esc(s.school_name)}</h1>
    ${lines.map((x) => `<div class="muted">${esc(x)}</div>`).join("")}</div></div>`;
}

const ORD = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth"];
const cap = (x?: string) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : "");
const val = (v: string) => (v ? `<b>${esc(v)}</b>` : `<span class="blank">${BLANK}</span>`);

export function receiptSlip(school: School, r: Receipt): string {
  const rows = r.items.map((i) => `<tr><td>${esc(i.fee_name)}${i.label ? " · " + esc(i.label) : ""}</td><td class="r">${rupees(i.amount)}</td></tr>`).join("");
  return `${head(school)}<div class="title">FEE RECEIPT</div>
    <div class="row"><b>No: ${esc(r.receipt_no)}</b><span>Date: ${niceDate(r.paid_on)}</span></div>
    <div class="row"><span>Name: <b>${esc(r.student_name)}</b></span><span>Class: <b>${esc(classOf(r))}</b></span></div>
    <div class="row"><span>Father: ${esc(r.father_name || BLANK)}</span><span>Adm. no: ${esc(r.admission_number)}</span></div>
    <table class="fee"><tr><th>Fee</th><th class="r">Amount</th></tr>${rows}<tr class="total"><td>Total</td><td class="r">${rupees(r.total)}</td></tr></table>
    <div class="row"><span>Paid by ${esc(MODE[r.mode] || r.mode)}${r.reference ? " · " + esc(r.reference) : ""}</span><span>Received by ${esc(r.collected_by)}</span></div>
    <div class="signs"><span></span><span>Signature</span></div>`;
}

/** Fee due slip for parents: every unpaid fee up to the chosen date, with a last date to pay */
export function feeDueSlip(school: School, f: FeeSlip, o: { upto: string; lastDate: string; note: string }): string {
  const rows = f.items.map((i) => `<tr><td>${esc(i.fee_name)}${i.label ? " · " + esc(i.label) : ""}${i.due_date ? ` <span class="muted">(due ${niceDate(i.due_date)})</span>` : ""}</td><td class="r">${rupees(i.amount)}</td></tr>`).join("");
  return `${head(school)}<div class="title">FEE DUE SLIP</div>
    <div class="row"><span>Dues up to: <b>${niceDate(o.upto)}</b></span><span>Last date to pay: <b>${o.lastDate ? niceDate(o.lastDate) : BLANK}</b></span></div>
    <div class="row"><span>Name: <b>${esc(f.student_name)}</b></span><span>Class: <b>${esc(classOf(f))}</b></span></div>
    <div class="row"><span>Father: ${esc(f.father_name || BLANK)}</span><span>Adm. no: ${esc(f.admission_number)}</span></div>
    <table class="fee"><tr><th>Fee</th><th class="r">Amount due</th></tr>${rows}<tr class="total"><td>Total due</td><td class="r">${rupees(f.total)}</td></tr></table>
    ${o.note ? `<div class="muted">${esc(o.note)}</div>` : ""}
    <div class="signs"><span></span><span>Signature</span></div>`;
}

export interface CertType { key: string; label: string; title: string; body: string }
export const CERTS: CertType[] = [
  { key: "tc", label: "Transfer Certificate (TC)", title: "TRANSFER CERTIFICATE", body: "" },
  { key: "character", label: "Character Certificate", title: "CHARACTER CERTIFICATE",
    body: "This is to certify that {name}, {child_of} Shri {father} and Smt. {mother}, admission no. {adm_no}, is / was a student of {class} of this school.\n\nTo the best of our knowledge, {he_she} bears a good moral character and {his_her} conduct in the school has been good.\n\nWe wish {him_her} all success in life." },
  { key: "bonafide", label: "Bonafide / Study Certificate", title: "BONAFIDE CERTIFICATE",
    body: "This is to certify that {name}, {child_of} Shri {father} and Smt. {mother}, admission no. {adm_no}, is a bonafide student of this school, studying in {class} in the session {session}.\n\nAs per the school records, {his_her} date of birth is {dob} ({dob_words}) and {his_her} address is {address}.\n\nThis certificate is issued on request." },
  { key: "dob", label: "Date of Birth Certificate", title: "DATE OF BIRTH CERTIFICATE",
    body: "This is to certify that as per the school records, the date of birth of {name}, {child_of} Shri {father} and Smt. {mother}, admission no. {adm_no}, {class}, is {dob} ({dob_words})." },
  { key: "custom", label: "Other (write your own)", title: "CERTIFICATE",
    body: "This is to certify that {name}, {child_of} Shri {father}, of {class}, " },
];
export const PLACEHOLDERS = ["name", "father", "mother", "class", "session", "adm_no", "roll_no", "pen", "dob", "dob_words", "admission_date",
  "address", "child_of", "he_she", "his_her", "him_her"];

/** Certificate text as HTML: the student's details in bold, missing ones as a line to fill by hand */
export function fillHtml(body: string, s: CertStudent): string {
  const v = values(s);
  return body.split(/(\{\w+\})/).map((part) => {
    const k = part.match(/^\{(\w+)\}$/)?.[1];
    return k && k in v ? (["child_of", "he_she", "his_her", "him_her"].includes(k) ? esc(v[k]) : val(v[k])) : esc(part);
  }).join("");
}

function values(s: CertStudent): Record<string, string> {
  const g = s.gender === "male" ? ["son of", "he", "his", "him"] : s.gender === "female" ? ["daughter of", "she", "her", "her"]
    : ["child of", "he/she", "his/her", "him/her"];
  return {
    name: s.name, father: s.father_name, mother: s.mother_name, class: classOf(s), session: s.session, adm_no: s.admission_number,
    roll_no: s.roll_number, pen: s.pen, dob: niceDate(s.date_of_birth), dob_words: dateInWords(s.date_of_birth),
    admission_date: niceDate(s.admission_date), address: s.address, child_of: g[0], he_she: g[1], his_her: g[2], him_her: g[3],
  };
}

export function fillText(body: string, s: CertStudent): string {
  const g = s.gender === "male" ? ["son of", "he", "his", "him"] : s.gender === "female" ? ["daughter of", "she", "her", "her"]
    : ["child of", "he/she", "his/her", "him/her"];
  const v: Record<string, string> = {
    name: s.name, father: s.father_name, mother: s.mother_name, class: classOf(s), session: s.session, adm_no: s.admission_number,
    roll_no: s.roll_number, pen: s.pen, dob: niceDate(s.date_of_birth), dob_words: dateInWords(s.date_of_birth),
    admission_date: niceDate(s.admission_date), address: s.address, child_of: g[0], he_she: g[1], his_her: g[2], him_her: g[3],
  };
  return body.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] || BLANK : m));
}

export interface TcFields { result: string; promoted: string; workingDays: string; presentDays: string; conduct: string; leftOn: string; reason: string; remarks: string }

/** TC values from the school records; anything typed on the page wins (blank = use the record) */
export function tcAuto(s: CertStudent): TcFields {
  const pct = s.last_percentage != null ? ` (${s.last_percentage}%)` : "";
  const res = s.last_result ? `${s.last_exam || "Last exam"}: ${cap(s.last_result)}${pct}` : "";
  const pass = s.last_result === "pass";
  return {
    result: res,
    promoted: !s.last_result ? "" : pass ? `Yes${s.next_class ? `, to ${s.next_class}` : ""}` : "No",
    workingDays: s.working_days ? String(s.working_days) : "", presentDays: s.working_days ? String(s.present_days ?? 0) : "",
    conduct: "Good", leftOn: s.left_on || "", reason: s.leave_reason || "", remarks: "",
  };
}

export function certificateSlip(school: School, s: CertStudent, o: { type: CertType; title: string; body: string; no: string; issuedOn: string; tc: TcFields }): string {
  const no = o.no || (o.type.key === "tc" ? s.tc_no || "" : "");
  const top = `${head(school)}<div class="band"><span>${esc(o.title)}</span></div>
    <div class="meta"><span>Certificate No.: ${val(no)}</span><span>Admission No.: ${val(s.admission_number)}</span><span>Date: ${val(niceDate(o.issuedOn))}</span></div>`;
  const signs = (l: string[]) => `<div class="signs">${l.map((x) => `<div><i></i><span>${x}</span></div>`).join("")}</div>`;
  const place = [school.city, school.state].filter(Boolean).join(", ");
  const foot = `<div class="place">Place: ${val(place)}<br>Date: ${val(niceDate(o.issuedOn))}</div>`;
  if (o.type.key !== "tc")
    return `<div class="cert">${top}<div class="body">${fillHtml(o.body, s)}</div>${foot}${signs(["Class Teacher", "Checked by", "Principal (Seal)"])}</div>`;
  const auto = tcAuto(s);
  const t = Object.fromEntries(Object.entries(auto).map(([k, v]) => [k, (o.tc[k as keyof TcFields] || "").trim() || v])) as unknown as TcFields;
  const lvl = s.class_level && ORD[s.class_level] ? ` (${ORD[s.class_level]})` : "";
  const rows: [string, string][] = [
    ["Name of the student", s.name], ["Mother's name", s.mother_name], ["Father's / Guardian's name", s.father_name],
    ["Date of birth (in figures)", niceDate(s.date_of_birth)], ["Date of birth (in words)", dateInWords(s.date_of_birth)],
    ["Nationality", s.nationality], ["Category (General / SC / ST / OBC)", s.category && s.category !== "not_specified" ? s.category.toUpperCase() : ""],
    ["Religion", s.religion && s.religion !== "not_specified" ? cap(s.religion) : ""],
    ["PEN (UDISE+)", s.pen], ["Date of first admission in the school, with class", [niceDate(s.admission_date), s.admission_class].filter(Boolean).join(", ")],
    ["Class in which the student last studied", classOf(s) ? `${classOf(s)}${lvl}` : ""], ["Session", s.session],
    ["Last examination taken, with result", t.result], ["Subjects studied", s.subjects || ""],
    ["Whether qualified for promotion to a higher class", t.promoted],
    ["School dues", s.due > 0 ? `${rupees(s.due)} pending` : "All dues paid"],
    ["Total working days in the session", t.workingDays], ["Total days present", t.presentDays], ["General conduct", t.conduct],
    ["Date of leaving the school", niceDate(t.leftOn)], ["Reason for leaving the school", t.reason], ["Any other remarks", t.remarks],
  ];
  return `<div class="cert">${top}<table class="tc">${rows.map(([k, v], i) => `<tr><td>${i + 1}.</td><td>${k}</td><td>${val(v)}</td></tr>`).join("")}</table>
    <div class="note">Certified that the above information is in accordance with the school register.</div>
    ${foot}${signs(["Prepared by", "Checked by", "Principal (Seal)"])}</div>`;
}

// ─── Paper ───
export function buildPages(slips: string[], p: Paper): string {
  const cols = p.perPage === 4 || (p.perPage === 2 && p.w > p.h) ? 2 : 1;
  const rows = p.perPage / cols;
  const pageH = p.h - 0.3; // a hair less than the sheet, or browsers add an empty page
  const [sw, sh] = [p.w / cols, pageH / rows];
  const font = Math.min(13, Math.max(6, 9 * Math.sqrt((sw * sh) / (105 * 148.5)))); // 9pt on a quarter of A4
  const pages: string[] = [];
  for (let i = 0; i < slips.length; i += p.perPage)
    pages.push(`<div class="page">${slips.slice(i, i + p.perPage).map((s) => `<div class="slip">${s}</div>`).join("")}</div>`);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Print</title><style>
    @page{size:${p.w}mm ${p.h}mm;margin:0} *{box-sizing:border-box} body{margin:0;font-family:Arial,sans-serif;color:#000}
    .page{width:${p.w}mm;height:${pageH}mm;display:flex;flex-wrap:wrap;align-content:flex-start;overflow:hidden;break-after:page;background:#fff} .page:last-child{break-after:auto}
    .slip{width:${100 / cols}%;height:${100 / rows}%;padding:${Math.min(15, Math.max(4, sw * 0.06))}mm;font-size:${font}pt;line-height:1.4;overflow:hidden;display:flex;flex-direction:column;${p.perPage > 1 ? "border:1px dashed #bbb;" : ""}}
    .slip>*{flex-shrink:0} .head{display:flex;align-items:center;justify-content:center;gap:.8em;text-align:center;border-bottom:1.5px solid #000;padding-bottom:.5em}
    .head img{height:3.6em;max-width:6em;object-fit:contain} h1{font-size:1.5em;line-height:1.2;margin:0} .muted{font-size:.82em;color:#333}
    .title{text-align:center;font-weight:700;letter-spacing:.06em;margin:.7em 0 .3em;font-size:1.15em;text-decoration:underline;text-underline-offset:.25em}
    .row{display:flex;justify-content:space-between;gap:1em;margin-top:.35em} table{width:100%;border-collapse:collapse;margin-top:.7em;font-size:1em}
    .fee td,.fee th{border:1px solid #000;padding:.25em .5em;text-align:left} .fee .r{text-align:right;white-space:nowrap} .total td{font-weight:700}
    .tc td{padding:.22em .3em;vertical-align:top;border-bottom:1px dotted #888} .tc td:first-child{width:2.2em} .tc td:nth-child(2){width:45%}
    .body{white-space:pre-wrap;margin-top:1.6em;line-height:1.9;overflow-wrap:anywhere} .body.small{margin-top:.8em;line-height:1.4}
    .signs{margin-top:auto;padding-top:3em;display:flex;justify-content:space-between;gap:1em}
    .cert{flex:1;display:flex;flex-direction:column;border:3px double #1f2937;outline:1px solid #1f2937;outline-offset:3px;padding:1.2em 1.5em;font-family:"Times New Roman",Georgia,serif}
    .cert>*{flex-shrink:0} .cert .head{border-bottom:2px solid #1f2937} .cert h1{font-size:1.9em;letter-spacing:.04em;text-transform:uppercase}
    .cert .head img{height:4.6em;max-width:7em} .cert .muted{font-size:.85em;color:#222}
    .band{text-align:center;margin:.9em 0 .6em} .band span{display:inline-block;border:1.5px solid #1f2937;padding:.3em 1.4em;font-weight:700;letter-spacing:.12em;font-size:1.15em;background:#f3f4f6}
    .meta{display:flex;justify-content:space-between;flex-wrap:wrap;gap:.4em 1.2em;font-size:.95em;border-bottom:1px solid #9ca3af;padding-bottom:.45em}
    .cert .body{white-space:pre-wrap;text-align:justify;margin-top:1.4em;line-height:2.1;font-size:1.08em}
    .cert .tc{margin-top:.6em} .cert .tc td{padding:.26em .35em;border-bottom:1px solid #d1d5db} .cert .tc td:nth-child(2){width:46%}
    .blank{color:#555;letter-spacing:.05em} .note{margin-top:.8em;font-style:italic;font-size:.92em}
    .place{margin-top:1.2em;font-size:.95em;line-height:1.7}
    .cert .signs{padding-top:2.6em} .cert .signs>div{flex:1;text-align:center;font-weight:700;font-size:.92em} .cert .signs i{display:block;border-top:1px solid #000;margin:0 12% .3em}
    @media screen{html{background:#e2e8f0} .page{margin:12px auto;box-shadow:0 1px 4px #0003}}
  </style></head><body>${pages.join("")}</body></html>`;
}

/** A long text (question paper, lesson plan) under the school's name, over as many A4 pages as it needs. The answer key gets its own page. */
export function textPaper(school: School | null, title: string, body: string): string {
  const key = body.search(/^\W*(answer key|उत्तर कुंजी|उत्तरमाला).*$/im);
  const parts = key > 0 ? [body.slice(0, key), body.slice(key)] : [body];
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    @page{size:A4;margin:15mm} body{margin:0;font-family:Arial,sans-serif;font-size:11.5pt;line-height:1.55;color:#000}
    .head{display:flex;align-items:center;justify-content:center;gap:12px;text-align:center;border-bottom:1.5px solid #000;padding-bottom:8px;margin-bottom:14px}
    .head img{height:52px} h1{font-size:18pt;margin:0} .muted{font-size:9pt} .text{white-space:pre-wrap;overflow-wrap:anywhere} .text+.text{break-before:page}
  </style></head><body>${school ? head(school) : ""}${parts.map((p) => `<div class="text">${esc(p.trim())}</div>`).join("")}</body></html>`;
}

/** Shrinks the text of slips that are too full. Returns how many still do not fit (they would be cut on paper). */
export function fitSlips(doc: Document): number {
  let bad = 0;
  doc.querySelectorAll<HTMLElement>(".slip").forEach((el) => {
    let size = parseFloat(doc.defaultView!.getComputedStyle(el).fontSize);
    const over = () => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
    while (over() && size > 7) el.style.fontSize = `${(size -= 0.5)}px`;
    if (over()) bad++;
  });
  return bad;
}
