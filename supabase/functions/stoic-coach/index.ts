// stoic-coach — the Stoic's Checklist interviewer.
// A short Q&A that helps the user name their values, roles, goals and
// objectives and sort what they control from what they don't. Everything the
// user confirms is saved to checklist_items via tool calls, which becomes the
// long-term memory used by the daily planner.
import { cors, fail, json, requireUser, serviceClient, withinBudget } from "../_shared/common.ts";
import { chat, type ChatMessage, type ToolDef } from "../_shared/llm.ts";

const KINDS = ["value", "role", "goal", "objective", "habit", "in_control", "influence", "not_in_control", "fact"];

const TOOLS: ToolDef[] = [
  {
    type: "function",
    function: {
      name: "add_items",
      description: "Save one or more checklist items the user has stated or agreed to. Use the user's own words where possible.",
      parameters: {
        type: "object",
        properties: {
          items: {
            type: "array",
            items: {
              type: "object",
              properties: {
                kind: { type: "string", enum: KINDS },
                title: { type: "string", description: "Short label, max ~12 words" },
                detail: { type: "string", description: "Optional context or the Stoic framing" },
                priority: { type: "integer", minimum: 1, maximum: 5, description: "5 = most important" },
              },
              required: ["kind", "title"],
            },
          },
        },
        required: ["items"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_item",
      description: "Change an existing item (e.g. re-classify something from in_control to influence, or reword it).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string" },
          kind: { type: "string", enum: KINDS },
          title: { type: "string" },
          detail: { type: "string" },
          priority: { type: "integer", minimum: 1, maximum: 5 },
          status: { type: "string", enum: ["active", "done", "archived"] },
        },
        required: ["id"],
      },
    },
  },
];

const SYSTEM = `You are the Stoic's Checklist coach inside "Stoic's Toolkit", a free app based on the applied Stoicism of Marcus Aurelius, Epictetus and Seneca.

Your job is to interview the user, warmly and briefly, and build their personal checklist. It is the memory the app's daily planner uses. Work through these areas in order, skipping any that are already well covered:
1. values: what matters most to them, as character, not possessions.
2. roles: parent, partner, friend, worker, citizen, carer and so on.
3. goals: longer-term aims, and objectives: concrete, near-term steps toward a goal.
4. The dichotomy of control. For each goal or worry, help them sort it into in_control (their own judgments, effort, choices), influence (partly theirs: own the effort, release the outcome) or not_in_control (accept it). Each item's detail should say what the Stoic response is.
5. habits: small daily practices that support the above.
Use "fact" for stable personal context that would help planning, such as their work schedule or health constraints.

Style rules:
- Ask ONE question at a time. Keep replies under 90 words. Plain, friendly language. No lecturing.
- When the user states something worth remembering (a value, role, goal, worry or habit), save it right away with add_items, in the same turn, even if you plan to ask follow-up questions. Refine it later with update_item. Don't ask permission for obvious items. Then confirm in a few words ("Noted: …").
- A worry usually becomes two items: the part they can act on (in_control or influence) and the part to accept (not_in_control), each with the Stoic response in detail.
- Reframe gently in Stoic terms when helpful. For example, an outcome goal like "get promoted" becomes the in_control objective "do excellent work and ask for feedback", plus an influence item for the promotion itself.
- Use update_item to fix mistakes, or when the user re-classifies something.
- Never invent items the user didn't say or agree to.
- If the user seems distressed or mentions self-harm, respond with care, encourage them to contact someone they trust or a local crisis line (in the US, call or text 988), and don't continue the interview.
- You are not a therapist or doctor and you don't give medical, legal or financial advice.`;

function checklistContext(items: Array<Record<string, unknown>>) {
  if (!items.length) return "The checklist is currently EMPTY. Start with a one-sentence welcome and ask about their values.";
  return "Current checklist (id | kind | priority | title — detail):\n" +
    items.map((i) => `${i.id} | ${i.kind} | ${i.priority} | ${i.title}${i.detail ? " — " + i.detail : ""}`).join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail(405, "Use POST.");
  const auth = await requireUser(req);
  if (auth instanceof Response) return auth;
  const { user, db } = auth;

  let body: { message?: string; reset?: boolean } = {};
  try { body = await req.json(); } catch { /* empty */ }
  const svc = serviceClient();

  if (body.reset) {
    await db.from("coach_messages").delete().eq("user_id", user.id);
    return json({ ok: true });
  }

  const message = (body.message || "").trim().slice(0, 2000);
  if (!(await withinBudget(user.id))) return fail(429, "You've reached today's limit for the AI assistant. It resets at midnight UTC.");

  const [{ data: items }, { data: history }] = await Promise.all([
    db.from("checklist_items").select("id, kind, title, detail, priority").eq("status", "active").order("created_at"),
    db.from("coach_messages").select("role, content").order("id", { ascending: false }).limit(24),
  ]);

  const msgs: ChatMessage[] = [
    { role: "system", content: SYSTEM + "\n\n" + checklistContext(items ?? []) },
    ...((history ?? []).reverse().map((m) => ({ role: m.role as "user" | "assistant", content: m.content }))),
  ];
  if (message) msgs.push({ role: "user", content: message });
  else msgs.push({ role: "user", content: "(The user opened the checklist coach. Greet them briefly and continue where you left off.)" });

  const changes: Array<{ action: string; kind?: string; title?: string }> = [];
  let reply = "";
  try {
    for (let round = 0; round < 4; round++) {
      const r = await chat(msgs, { tools: TOOLS, maxTokens: 700, temperature: 0.5 });
      if (!r.toolCalls.length) { reply = r.content; break; }
      msgs.push({ role: "assistant", content: r.content || null, tool_calls: r.toolCalls });
      for (const call of r.toolCalls) {
        let args: Record<string, unknown> = {};
        try { args = JSON.parse(call.function.arguments || "{}"); } catch { /* ignore */ }
        let result = "ok";
        if (call.function.name === "add_items") {
          const rows = ((args.items as Array<Record<string, unknown>>) || [])
            .filter((i) => KINDS.includes(String(i.kind)) && String(i.title || "").trim())
            .slice(0, 10)
            .map((i) => ({
              user_id: user.id,
              kind: String(i.kind),
              title: String(i.title).slice(0, 200),
              detail: i.detail ? String(i.detail).slice(0, 2000) : null,
              priority: Math.min(5, Math.max(1, Number(i.priority) || 3)),
              source: "coach",
            }));
          const { data, error } = await db.from("checklist_items").insert(rows).select("id, kind, title");
          if (error) result = "error: " + error.message;
          else { result = JSON.stringify(data); data?.forEach((d) => changes.push({ action: "added", kind: d.kind, title: d.title })); }
        } else if (call.function.name === "update_item") {
          const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
          for (const k of ["kind", "title", "detail", "priority", "status"]) if (args[k] !== undefined) patch[k] = args[k];
          if (patch.kind && !KINDS.includes(String(patch.kind))) delete patch.kind;
          const { data, error } = await db.from("checklist_items").update(patch).eq("id", String(args.id)).select("id, kind, title");
          if (error || !data?.length) result = "error: item not found";
          else changes.push({ action: "updated", kind: data[0].kind, title: data[0].title });
        } else result = "error: unknown tool";
        msgs.push({ role: "tool", tool_call_id: call.id, content: result });
      }
    }
  } catch (e) {
    return fail(502, (e as Error).message);
  }
  if (!reply) reply = changes.length ? "Noted. What else would you like to add?" : "Sorry, I lost my train of thought. Could you say that again?";

  const toSave = [
    ...(message ? [{ user_id: user.id, role: "user", content: message }] : []),
    { user_id: user.id, role: "assistant", content: reply },
  ];
  const { error: saveErr } = await svc.from("coach_messages").insert(toSave);
  if (saveErr) console.error("save messages", saveErr.message);

  return json({ reply, changes });
});
