// AI Assistant: backend routers/ai_tools.py (school) — the AI key lives only on the server
import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api";

export type AiToolKey = "lesson_plan" | "question_paper" | "chapter_summary" | "homework" | "notice";
export interface AiInfo {
  connected: boolean; month_remaining: number; max_chapters: number;
  tools: { key: AiToolKey; title: string; description: string; needs_chapters: boolean }[];
}
export interface AiDraft {
  id: string; tool: AiToolKey; title: string; from_cache: boolean; created_at: string;
  output: string; heading?: string; body?: string; // heading and body: homework and notices only
}

export const aiError = (e: unknown, fallback: string): string => {
  const x = e as { code?: string; response?: { data?: { error?: { message?: string }; detail?: string } } };
  const server = x?.response?.data?.error?.message || x?.response?.data?.detail;
  if (typeof server === "string") return server;
  return x?.code === "ECONNABORTED" ? "This is taking long. Look in Drafts in a few minutes." : fallback;
};

export const useAiInfo = (enabled = true) =>
  useQuery({
    queryKey: ["ai-info"],
    queryFn: async () => (await api.get("/ai/tools", { params: { v: 2 } })).data.data as AiInfo,
    enabled,
  });

/** Can take up to 2.5 minutes. The server saves the draft even if this page is closed. */
export const aiGenerate = async (body: Record<string, unknown>) =>
  (await api.post("/ai/generate", body, { timeout: 180_000 })).data.data as AiDraft;
