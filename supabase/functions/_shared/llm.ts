// OpenRouter (OpenAI-compatible) chat completions.
// Rules carried over from conexo-network: non-reasoning model, pinned versioned
// ID, handle finish_reason "length" for both empty and truncated content.

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}
export interface ToolCall { id: string; type: "function"; function: { name: string; arguments: string } }
export interface ToolDef { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } }

export interface ChatOptions {
  tools?: ToolDef[];
  maxTokens?: number;
  temperature?: number;
  json?: boolean;
  /** Use OpenRouter's web search plugin so the model can draw on current web knowledge. */
  web?: boolean;
}

import { secret } from "./common.ts";

export const DEFAULT_MODEL = "anthropic/claude-haiku-4.5";

export async function chat(messages: ChatMessage[], opts: ChatOptions = {}) {
  const key = await secret("OPENROUTER_API_KEY");
  if (!key) throw new Error("The AI service is not configured yet (missing OPENROUTER_API_KEY).");
  const body: Record<string, unknown> = {
    model: (await secret("OPENROUTER_MODEL")) || DEFAULT_MODEL,
    messages,
    max_tokens: opts.maxTokens ?? 1200,
    temperature: opts.temperature ?? 0.6,
  };
  if (opts.tools?.length) body.tools = opts.tools;
  if (opts.json) body.response_format = { type: "json_object" };
  if (opts.web) body.plugins = [{ id: "web", max_results: 4 }];

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": Deno.env.get("APP_URL") || "https://github.com/Conexo-Casa/stoics-toolkit",
      "X-Title": "Stoic's Toolkit",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const t = await res.text();
    console.error("openrouter", res.status, t.slice(0, 400));
    throw new Error(`The AI service returned an error (${res.status}). Please try again in a moment.`);
  }
  const data = await res.json();
  const choice = data.choices?.[0];
  const msg = choice?.message ?? {};
  let content: string = msg.content ?? "";
  if (choice?.finish_reason === "length" && content) {
    // Trim a half-sentence back to the last complete one.
    const ends = [...content.matchAll(/[.!?]["')\]]*/g)];
    if (ends.length) { const last = ends[ends.length - 1]; content = content.slice(0, (last.index ?? 0) + last[0].length); }
  }
  return {
    content,
    toolCalls: (msg.tool_calls ?? []) as ToolCall[],
    finish: choice?.finish_reason as string | undefined,
    annotations: (msg.annotations ?? []) as Array<{ type: string; url_citation?: { url: string; title?: string } }>,
  };
}

/** Parse a JSON object from model output, tolerating ```json fences. */
export function parseJsonObject<T = unknown>(s: string): T | null {
  const cleaned = s.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try { return JSON.parse(cleaned) as T; } catch { /* fall through */ }
  const a = cleaned.indexOf("{"), b = cleaned.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(cleaned.slice(a, b + 1)) as T; } catch { /* ignore */ } }
  return null;
}
