// Amber note when a section gets more students than its seats. Only a warning: the school may still go on.
export default function SeatsNote({ label, seats, students, adding = 1 }: { label: string; seats?: number | null; students?: number; adding?: number }) {
  const after = (students ?? 0) + adding;
  if (!seats || after <= seats) return null;
  return (
    <p role="status" className="mt-2 text-sm text-amber-800">
      {label} has {seats} {seats === 1 ? "seat" : "seats"} and will have {after} students. You can still go on, or change the seats in Classes.
    </p>
  );
}
