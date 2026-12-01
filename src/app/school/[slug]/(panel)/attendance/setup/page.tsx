"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

// The old setup wizard only saved to the browser; attendance is configured in Settings now.
export default function AttendanceSetupRedirect() {
  const params = useParams();
  const router = useRouter();
  useEffect(() => {
    router.replace(`/school/${params.slug}/attendance/settings`);
  }, [params.slug, router]);
  return null;
}
