// Indian festivals and national days, 2026-2027. Static on purpose: no free API is reliable for this,
// and the dates are fixed once a year by the Government.
// Sources (reviewed 2026-12-20):
//  - 2027: DoPT OM F.No. 12/2/2023-JCA dated 16 July 2026, Annexure I (gazetted) and II (restricted), Delhi offices,
//    read from the copy on govtstaff.com (not the DoPT PDF itself). The copy prints Ram Navami as "March 15, Thursday";
//    the 1st Navratra is 7 April, so it is taken as 15 April (a Thursday). Recheck against the DoPT PDF when possible.
//  - 2026 gazetted: CGEWCC Chennai print of DoPT OM dated 3 July 2025 (it gives Bakrid as 28 May; 27 May kept for
//    Delhi). Holi, Ram Navami, Janmashtami and all 2026 optional / observance dates are NOT checked against a source.
//  - Observances (Teachers' Day, Children's Day, etc.) are fixed calendar days.
// Update once a year when DoPT issues the next OM (usually June-July). Lunar / moon-sighting dates are `varies: true`.

export type FestivalKind = "national" | "gazetted" | "restricted" | "observance";

export interface Festival {
  date: string; // YYYY-MM-DD
  name: string;
  kind: FestivalKind;
  faith?: "Hindu" | "Muslim" | "Sikh" | "Christian" | "Jain" | "Buddhist" | "Parsi";
  varies?: boolean;
}

type Row = [string, string, FestivalKind, Festival["faith"]?, boolean?];

const H = "Hindu", M = "Muslim", S = "Sikh", C = "Christian", J = "Jain", B = "Buddhist", P = "Parsi";

const rows: Row[] = [
  // ── 2026 ──
  ["2026-01-01", "New Year's Day", "observance"],
  ["2026-01-13", "Lohri", "restricted", S],
  ["2026-01-14", "Makar Sankranti", "restricted", H],
  ["2026-01-15", "Pongal", "restricted", H],
  ["2026-01-23", "Basant Panchami", "restricted", H, true],
  ["2026-01-23", "Netaji Subhas Chandra Bose Jayanti", "observance"],
  ["2026-01-26", "Republic Day", "national"],
  ["2026-02-01", "Guru Ravidas Jayanti", "restricted", H, true],
  ["2026-02-15", "Maha Shivratri", "restricted", H, true],
  ["2026-02-19", "Shivaji Jayanti", "restricted"],
  ["2026-03-03", "Holika Dahan", "restricted", H, true],
  ["2026-03-04", "Holi", "gazetted", H, true],
  ["2026-03-19", "Ugadi / Gudi Padwa", "restricted", H, true],
  ["2026-03-21", "Id-ul-Fitr", "gazetted", M, true],
  ["2026-03-26", "Ram Navami", "gazetted", H, true],
  ["2026-03-31", "Mahavir Jayanti", "gazetted", J, true],
  ["2026-04-03", "Good Friday", "gazetted", C],
  ["2026-04-05", "Easter Sunday", "restricted", C],
  ["2026-04-14", "Ambedkar Jayanti", "national"],
  ["2026-04-14", "Vaisakhi", "restricted", S],
  ["2026-05-01", "Buddha Purnima", "gazetted", B, true],
  ["2026-05-27", "Id-ul-Zuha (Bakrid)", "gazetted", M, true],
  ["2026-06-26", "Muharram", "gazetted", M, true],
  ["2026-07-16", "Rath Yatra", "restricted", H, true],
  ["2026-08-15", "Independence Day", "national"],
  ["2026-08-26", "Milad-un-Nabi", "gazetted", M, true],
  ["2026-08-26", "Onam", "restricted", H, true],
  ["2026-08-28", "Raksha Bandhan", "restricted", H, true],
  ["2026-09-04", "Janmashtami", "gazetted", H, true],
  ["2026-09-05", "Teachers' Day", "observance"],
  ["2026-09-14", "Ganesh Chaturthi", "restricted", H, true],
  ["2026-10-02", "Gandhi Jayanti", "national"],
  ["2026-10-19", "Maha Ashtami", "restricted", H, true],
  ["2026-10-20", "Dussehra", "gazetted", H, true],
  ["2026-10-26", "Valmiki Jayanti", "restricted", H, true],
  ["2026-10-29", "Karwa Chauth", "restricted", H, true],
  ["2026-11-07", "Naraka Chaturdashi", "restricted", H, true],
  ["2026-11-08", "Diwali", "gazetted", H, true],
  ["2026-11-09", "Govardhan Puja", "restricted", H, true],
  ["2026-11-11", "Bhai Dooj", "restricted", H, true],
  ["2026-11-14", "Children's Day", "observance"],
  ["2026-11-15", "Chhath Puja", "restricted", H, true],
  ["2026-11-24", "Guru Nanak Jayanti", "gazetted", S, true],
  ["2026-11-24", "Guru Tegh Bahadur Martyrdom Day", "restricted", S],
  ["2026-12-24", "Christmas Eve", "restricted", C],
  ["2026-12-25", "Christmas", "gazetted", C],
  // ── 2027 ──
  ["2027-01-01", "New Year's Day", "restricted"],
  ["2027-01-13", "Lohri", "observance", S],
  ["2027-01-14", "Makar Sankranti", "restricted", H],
  ["2027-01-15", "Pongal", "restricted", H],
  ["2027-01-15", "Guru Gobind Singh Jayanti", "restricted", S, true],
  ["2027-01-23", "Netaji Subhas Chandra Bose Jayanti", "observance"],
  ["2027-01-26", "Republic Day", "national"],
  ["2027-02-11", "Basant Panchami", "restricted", H, true],
  ["2027-02-19", "Shivaji Jayanti", "restricted"],
  ["2027-02-20", "Guru Ravidas Jayanti", "restricted", H, true],
  ["2027-03-02", "Swami Dayananda Saraswati Jayanti", "restricted", H, true],
  ["2027-03-05", "Jamat-ul-Vida", "restricted", M, true],
  ["2027-03-06", "Maha Shivratri", "restricted", H, true],
  ["2027-03-10", "Id-ul-Fitr", "gazetted", M, true],
  ["2027-03-22", "Holika Dahan", "restricted", H, true],
  ["2027-03-23", "Holi", "gazetted", H, true],
  ["2027-03-26", "Good Friday", "gazetted", C],
  ["2027-03-28", "Easter Sunday", "restricted", C],
  ["2027-04-07", "Ugadi / Gudi Padwa / Chaitra Navratri", "restricted", H, true],
  ["2027-04-14", "Ambedkar Jayanti", "national"],
  ["2027-04-14", "Vaisakhi", "restricted", S],
  ["2027-04-15", "Ram Navami", "gazetted", H, true],
  ["2027-04-19", "Mahavir Jayanti", "gazetted", J, true],
  ["2027-05-09", "Rabindranath Tagore Jayanti", "restricted"],
  ["2027-05-17", "Id-ul-Zuha (Bakrid)", "gazetted", M, true],
  ["2027-05-20", "Buddha Purnima", "gazetted", B, true],
  ["2027-06-16", "Muharram", "gazetted", M, true],
  ["2027-07-05", "Rath Yatra", "restricted", H, true],
  ["2027-08-15", "Independence Day", "national"],
  ["2027-08-15", "Milad-un-Nabi", "gazetted", M, true],
  ["2027-08-15", "Parsi New Year", "restricted", P],
  ["2027-08-17", "Raksha Bandhan", "restricted", H, true],
  ["2027-08-25", "Janmashtami", "gazetted", H, true],
  ["2027-09-04", "Ganesh Chaturthi", "restricted", H, true],
  ["2027-09-05", "Teachers' Day", "observance"],
  ["2027-09-12", "Onam", "restricted", H, true],
  ["2027-10-02", "Gandhi Jayanti", "national"],
  ["2027-10-07", "Maha Ashtami", "restricted", H, true],
  ["2027-10-08", "Maha Navami", "restricted", H, true],
  ["2027-10-09", "Dussehra", "gazetted", H, true],
  ["2027-10-15", "Valmiki Jayanti", "restricted", H, true],
  ["2027-10-18", "Karwa Chauth", "restricted", H, true],
  ["2027-10-28", "Naraka Chaturdashi", "restricted", H, true],
  ["2027-10-29", "Diwali", "gazetted", H, true],
  ["2027-10-30", "Govardhan Puja", "restricted", H, true],
  ["2027-10-31", "Bhai Dooj", "restricted", H, true],
  ["2027-11-04", "Chhath Puja", "restricted", H, true],
  ["2027-11-14", "Guru Nanak Jayanti", "gazetted", S, true],
  ["2027-11-14", "Children's Day", "observance"],
  ["2027-11-24", "Guru Tegh Bahadur Martyrdom Day", "restricted", S],
  ["2027-12-12", "Hazrat Ali's Birthday", "restricted", M, true],
  ["2027-12-24", "Christmas Eve", "restricted", C],
  ["2027-12-25", "Christmas", "gazetted", C],
];

export const FESTIVALS: Festival[] = rows.map(([date, name, kind, faith, varies]) => ({ date, name, kind, faith, varies }));

export const FESTIVAL_YEARS = [2026, 2027];

export const KIND_LABEL: Record<FestivalKind, string> = {
  national: "National day",
  gazetted: "Gazetted holiday",
  restricted: "Optional holiday",
  observance: "Observance",
};
