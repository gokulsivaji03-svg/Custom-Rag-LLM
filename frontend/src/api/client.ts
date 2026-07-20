export interface ConstraintsAnalysis {
  important_constraints: string[];
  what_they_imply: string[];
  can_brute_force_pass: string;
}

export interface BruteForceAnalysis {
  approach: string;
  time_complexity: string;
  why_it_passes_or_fails: string;
}

export interface IdeaDiagnosis {
  user_idea: string;
  classification: string;
  what_was_good: string;
  why_it_fell_short: string;
  better_next_step: string;
}

export interface Metacognition {
  missed_checkpoint: string;
  better_question: string;
  key_observation: string;
  why_first_instinct: string;
  thinking_correction: string;
}

export interface Hint {
  level: number;
  hint: string;
}

export interface CoachingResponse {
  title: string;
  summary: string;
  constraints_analysis: ConstraintsAnalysis;
  brute_force_analysis: BruteForceAnalysis;
  idea_diagnosis: IdeaDiagnosis[];
  metacognition: Metacognition;
  hints: Hint[];
  what_to_improve: string[];
}

export interface SavedEntry {
  id: string;
  saved_at: string;
  message: string;
  response: CoachingResponse;
}

export interface EntrySummary {
  id: string;
  saved_at: string;
  title: string;
  summary: string;
  preview: string;
}

export interface AppSettings {
  deepseek_api_key_configured: boolean;
}

import { API_BASE_URL } from "../config";

export type ExportFormat = "json" | "markdown";

async function errorMessage(response: Response): Promise<string> {
  let message = response.statusText || "Request failed.";
  try {
    const payload = (await response.json()) as { detail?: string };
    message = payload.detail ?? message;
  } catch {
    // The response was not JSON; the status message above is safe to show.
  }
  return message;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }
  return (await response.json()) as T;
}

export async function getCoaching(message: string) {
  return request<CoachingResponse>("/api/coach", {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

export async function fetchSettings() {
  return request<AppSettings>("/api/settings");
}

export async function saveDeepSeekApiKey(apiKey: string) {
  return request<{ saved: boolean; deepseek_api_key_configured: boolean }>(
    "/api/settings/deepseek-key",
    {
      method: "POST",
      body: JSON.stringify({ api_key: apiKey }),
    },
  );
}

export async function saveEntry(payload: {
  message: string;
  response: CoachingResponse;
}) {
  return request<SavedEntry>("/api/save", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchEntries() {
  return request<EntrySummary[]>("/api/entries");
}

export async function fetchEntry(id: string) {
  return request<SavedEntry>(`/api/entries/${id}`);
}

export async function deleteEntry(id: string) {
  return request<{ deleted: boolean; id: string }>(`/api/entries/${id}`, {
    method: "DELETE",
  });
}

export async function fetchExport(id: string, format: ExportFormat) {
  const response = await fetch(`${API_BASE_URL}/api/export/${id}/${format}`);
  if (!response.ok) throw new Error(await errorMessage(response));

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
  const fallbackExtension = format === "json" ? "json" : "md";

  return {
    content: await response.text(),
    contentType:
      response.headers.get("Content-Type") ??
      (format === "json" ? "application/json" : "text/markdown"),
    filename: filenameMatch?.[1] ?? `${id}.${fallbackExtension}`,
  };
}
