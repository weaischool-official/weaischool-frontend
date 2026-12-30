// ============================================================
// WEAISCHOOL TEC — Providers
// React Query + Sonner (toast) providers
// ============================================================

"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast, Toaster } from "sonner";
import api from "@/lib/api";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  // Something was saved: every list kept in memory may be old, so the next page that shows one asks the server again
  useEffect(() => {
    const id = api.interceptors.response.use((r) => {
      if ((r.config.method || "get") !== "get") queryClient.invalidateQueries({ refetchType: "none" });
      return r;
    });
    return () => api.interceptors.response.eject(id);
  }, [queryClient]);

  useEffect(() => {
    if (!sessionStorage.getItem("session_ended")) return;
    sessionStorage.removeItem("session_ended");
    toast.info("Your session ended. Please sign in again.", { duration: 10_000 });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster
        position="top-right"
        theme="light"
        richColors
        closeButton
      />
    </QueryClientProvider>
  );
}