// HTML for the Print & Certificates page: slips (receipts / certificates) laid out on paper of any size.

export interface School {
  school_name: string; address: string; city: string; state: string; pincode: string; phone: string; email: string;
  logo_url: string; affiliation_number: string; school_code: string;
}
export interface Receipt {
  receipt_no: string; paid_on: string; mode: string; reference: string; student_name: string; admission_number: string;
  roll_number: string; father_name: string; class_name: string; section_name: string; collected_by: string; total: number;
  items: { fee_name: string; label: string; amount: number }[];
}
export interface CertStudent {
  id: string; name: string; admission_number: string; roll_number: string; pen: string; date_of_birth: string;
  admission_date: string; gender: string; category: string; nationality: string; status: string;
  father_name: string; mother_name: string; address: string; class_name: string; section_name: string;
  admission_class: string; session: string; due: number;
}
export interface Paper { w: number; h: number; perPage: 1 | 2 | 4 }

export const MODE: Record<string, string> = { cash: "Cash", upi: "UPI", cheque: "Cheque", bank_transfer: "Bank transfer", dd: "Demand draft" };
export const rupees = (n: number) => "₹" + (n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export const niceDate = (d: string) => (d ? d.split("-").reverse().join("-") : "");
export const classOf = (s: { class_name: string; section_name: string }) => s.class_name + (s.section_name ? `-${s.section_name}` : "");

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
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

export function certificateSlip(school: School, s: CertStudent, o: { type: CertType; title: string; body: string; no: string; issuedOn: string; tc: TcFields }): string {
  const top = `${head(school)}<div class="title">${esc(o.title)}</div><div class="row"><span>No: ${esc(o.no || BLANK)}</span><span>Date: ${niceDate(o.issuedOn) || BLANK}</span></div>`;
  const signs = (l: string[]) => `<div class="signs">${l.map((x) => `<span>${x}</span>`).join("")}</div>`;
  if (o.type.key !== "tc") return `${top}<div class="body">${esc(fillText(o.body, s))}</div>${signs(["Class teacher", "School seal", "Principal"])}`;
  const t = o.tc;
  const rows: [string, string][] = [
    ["Admission no.", s.admission_number], ["PEN (UDISE+)", s.pen], ["Name of student", s.name], ["Mother's name", s.mother_name],
    ["Father's name", s.father_name], ["Nationality", s.nationality], ["Category", s.category === "not_specified" ? "" : s.category.toUpperCase()],
    ["Date of birth (in figures)", niceDate(s.date_of_birth)], ["Date of birth (in words)", dateInWords(s.date_of_birth)],
    ["Date of admission and class", [niceDate(s.admission_date), s.admission_class].filter(Boolean).join(", ")],
    ["Class last studied", classOf(s)], ["Last exam taken and result", t.result], ["Qualified for promotion to a higher class", t.promoted],
    ["School dues", s.due > 0 ? `${rupees(s.due)} pending` : "No dues pending"], ["Total working days", t.workingDays], ["Days present", t.presentDays],
    ["General conduct", t.conduct], ["Date of leaving the school", niceDate(t.leftOn)], ["Reason for leaving", t.reason], ["Other remarks", t.remarks],
  ];
  return `${top}<table class="tc">${rows.map(([k, v], i) => `<tr><td>${i + 1}.</td><td>${k}</td><td><b>${esc(v)}</b></td></tr>`).join("")}</table>
    <div class="body small">Certified that the above information is in accordance with the school register.</div>${signs(["Class teacher", "Checked by", "Principal with seal"])}`;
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
    @media screen{html{background:#e2e8f0} .page{margin:12px auto;box-shadow:0 1px 4px #0003}}
  </style></head><body>${pages.join("")}</body></html>`;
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
