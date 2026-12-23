// ID cards (54 × 86 mm, portrait) for the Print page: 9 on an A4 sheet with cut lines, or one per page for a card printer.
import { classOf, esc, niceDate, type School } from "@/lib/printDocs";

export interface Card {
  id: string; name: string; adm: string; roll: string; dob: string; father: string; blood: string; phone: string; address: string;
  photo: string; class_name: string; section: string; designation?: string; department?: string;
}
export interface CardStyle { color: string; validTill: string; signer: string; address: boolean }

export function idCard(school: School, c: Card, staff: boolean, o: CardStyle): string {
  const rows: [string, string | undefined][] = staff
    ? [["Employee ID", c.adm], ["Department", c.department], ["Blood group", c.blood], ["Mobile", c.phone]]
    : [["Adm. no.", c.adm], ["Roll no.", c.roll], ["Father", c.father], ["Birth date", niceDate(c.dob)], ["Blood group", c.blood], ["Mobile", c.phone]];
  if (o.address) rows.push(["Address", c.address]);
  const sub = staff ? c.designation || "Staff" : `Class ${classOf({ class_name: c.class_name, section_name: c.section }).replace(/^class\s+/i, "")}`;
  return `<div class="top">${school.logo_url ? `<img src="${esc(school.logo_url)}" alt="">` : ""}<div><b>${esc(school.school_name)}</b>
      <span>${esc([school.city, school.phone].filter(Boolean).join(" · "))}</span></div></div>
    <div class="photo">${c.photo ? `<img src="${esc(c.photo)}" alt="" onerror="this.remove()">` : ""}<i>Photo</i></div>
    <div class="name">${esc(c.name)}</div><div class="sub">${esc(sub)}</div>
    <table>${rows.filter(([, v]) => v).map(([k, v]) => `<tr><td>${k}</td><td>${esc(v!)}</td></tr>`).join("")}</table>
    <div class="foot"><span>${o.validTill ? `Valid till ${esc(niceDate(o.validTill))}` : ""}</span><span class="sign">${/^principal$/i.test(o.signer.trim()) ? '<i class="sig"></i>' : ""}<u>${esc(o.signer)}</u></span></div>`;
}

export function cardSheets(cards: string[], sheet: "a4" | "card", color: string, signature = ""): string {
  const ink = /^#[0-9a-f]{6}$/i.test(color) ? color : "#4f46e5";
  const [w, h, each] = sheet === "a4" ? [210, 297, 9] : [54, 86, 1];
  const pages: string[] = [];
  for (let i = 0; i < cards.length; i += each) pages.push(`<div class="page">${cards.slice(i, i + each).map((c) => `<div class="card">${c}</div>`).join("")}</div>`);
  return `<!doctype html><html><head><meta charset="utf-8"><title>ID cards</title><style>
    @page{size:${w}mm ${h}mm;margin:0} *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact} body{margin:0;font-family:Arial,sans-serif;color:#0f172a}
    .page{width:${w}mm;height:${h - 0.3}mm;overflow:hidden;break-after:page;background:#fff;${sheet === "a4" ? "padding:11mm 18mm;display:grid;grid-template-columns:repeat(3,54mm);grid-auto-rows:86mm;gap:6mm;align-content:start" : ""}} .page:last-child{break-after:auto}
    .card{width:54mm;height:${sheet === "a4" ? 86 : 85.7}mm;overflow:hidden;display:flex;flex-direction:column;align-items:center;font-size:7pt;line-height:1.25;${sheet === "a4" ? "outline:.2mm dashed #94a3b8;" : ""}}
    .card>*{flex-shrink:0} .top{width:100%;min-height:15mm;background:${ink};color:#fff;display:flex;align-items:center;justify-content:center;gap:1.5mm;padding:1.5mm 2mm;text-align:center}
    .top img{width:9mm;height:9mm;object-fit:contain;background:#fff;border-radius:1mm;padding:.4mm} .top b{display:block;font-size:8pt;line-height:1.15} .top span{font-size:5.5pt}
    .photo{position:relative;width:21mm;height:25mm;margin-top:2mm;border:.5mm solid ${ink};border-radius:1mm;overflow:hidden;display:grid;place-items:center;background:#f1f5f9}
    .photo i{font-style:normal;color:#94a3b8} .photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .name{margin-top:1.2mm;padding:0 2mm;font-size:9pt;font-weight:700;text-align:center;line-height:1.1} .sub{color:${ink};font-weight:700;font-size:7.5pt;margin-top:.4mm}
    table{width:100%;border-collapse:collapse;margin-top:1mm;padding:0 3mm;display:block} td{padding:.15mm 0;vertical-align:top;overflow-wrap:anywhere} td:first-child{color:#475569;white-space:nowrap;padding-right:2mm} td:last-child{font-weight:700}
    .foot{width:100%;margin-top:auto;padding:0 3mm 1.5mm;display:flex;justify-content:space-between;align-items:flex-end;font-size:6pt} .sign{min-width:16mm;text-align:center} .sign u{display:block;text-decoration:none;border-top:.2mm solid #0f172a;padding-top:.3mm}
    ${signature ? `.sig{display:block;height:5mm;background:url(${signature}) center bottom/contain no-repeat}` : ""}
    @media screen{html{background:#e2e8f0} .page{margin:12px auto;box-shadow:0 1px 4px #0003}}
  </style></head><body>${pages.join("")}</body></html>`;
}

/** Shrinks the details of cards that are too full. Returns how many still do not fit. */
export function fitCards(doc: Document): number {
  let bad = 0;
  doc.querySelectorAll<HTMLElement>(".card").forEach((el) => {
    const over = () => el.scrollHeight > el.clientHeight + 1;
    const parts = el.querySelectorAll<HTMLElement>("table, .name");
    for (let size = 100; over() && size > 70; size -= 5) parts.forEach((p) => { p.style.zoom = `${size}%`; });
    if (over()) bad++;
  });
  return bad;
}
