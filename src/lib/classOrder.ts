// School classes in their real order: Play Group, Nursery, LKG, UKG, Class 1 … Class 12.
// numeric_level is the order (pre-primary uses -3 … 0); older classes without a level are placed by their name.

export const SCHOOL_CLASSES = [
  { name: "Play Group", level: -3 },
  { name: "Nursery", level: -2 },
  { name: "LKG", level: -1 },
  { name: "UKG", level: 0 },
  ...Array.from({ length: 12 }, (_, i) => ({ name: `Class ${i + 1}`, level: i + 1 })),
];

/** "5-A" reads "Class 5-A"; "Class 5-A" and "Play Group-A" stay as they are. */
export const classLabel = (name: string) => (/^\d/.test(name) ? `Class ${name}` : name);

const PRE_PRIMARY: Record<string, number> = { play: -3, playgroup: -3, pg: -3, prenursery: -3, nursery: -2, lkg: -1, kg1: -1, ukg: 0, kg2: 0, kg: 0 };

export function classRank(name: string, level?: number | null): number {
  if (level !== undefined && level !== null) return level;
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (key in PRE_PRIMARY) return PRE_PRIMARY[key];
  const n = name.match(/\d+/);
  return n ? Number(n[0]) : 99;
}

export const byClassOrder = (a: { name: string; numeric_level?: number | null }, b: { name: string; numeric_level?: number | null }) =>
  classRank(a.name, a.numeric_level) - classRank(b.name, b.numeric_level) || a.name.localeCompare(b.name, undefined, { numeric: true });
