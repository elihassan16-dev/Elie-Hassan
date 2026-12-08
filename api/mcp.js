// 🤖 Goldstone connector for Claude (MCP over Streamable HTTP, stateless JSON).
// Claude → Settings → Connectors → Add custom connector → https://gpflips.com/api/mcp
// Auth: OAuth (api/oauth/* + lib/mcpAuth.js) — every call runs as the teammate
// who connected (their name on tasks/messages, their own texting line); the
// identity comes from the token, never from anything Claude sends.
// Contractors can't connect.
import { userFromBearer, baseUrl, admin } from "../lib/mcpAuth.js";
import { TOOLS as BASE_TOOLS, runTool, UserError } from "../lib/mcpTools.js";
import { MORE_TOOLS, runMore } from "../lib/mcpMore.js";
import { MORE2_TOOLS, runMore2 } from "../lib/mcpMore2.js";
import { MORE3_TOOLS, runMore3 } from "../lib/mcpMore3.js";

const TOOLS = [...BASE_TOOLS, ...MORE_TOOLS, ...MORE2_TOOLS, ...MORE3_TOOLS];
const MORE = new Set(MORE_TOOLS.map((t) => t.name));
const MORE2 = new Set(MORE2_TOOLS.map((t) => t.name));
const MORE3 = new Set(MORE3_TOOLS.map((t) => t.name));

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const INSTRUCTIONS = `Goldstone Properties is a real-estate flip and rental company (team: Elie, Moshe, Esti). These tools act inside the team's app as the signed-in teammate.
- Properties are named by address; pass part of the address (e.g. "19 Orchard"). "company" means Company tasks; post_message with property "office" (no task) posts in the general 📌 Office Chat.
- save_contact adds or updates someone in the company contacts directory.
- Unread: unread_messages uses the app's own unread rules (property/task chats, Office Chat, contractor chats, texts); mark_read clears them for the teammate. For email: search_email with unread_only, and mark_email_read (by id, or all unread — optionally from one sender).
- update_property changes a property's status, address, Details fields and dates (deal numbers: admin only). A forward status change has a required checklist — the tool returns it; go through it with the user, then call again with checklist_confirmed=true.
- Tasks have an owner (assignee) and optionally a delegate who does the work; they can be urgent and can have checklist items.
- Showings come from ShowingTime (list_showings): it tells which agents were texted after the showing to ask how it went. To follow up, draft the text and use send_text (after the user's OK).
- Reverse prospecting (MLS): reverse_listings first (our listings, their MLS, agents we already have) → for each listing open its reverse-prospecting page in the teammate's own signed-in Chrome, open each NEW agent's business card (and ones marked NEEDS CELL) and read the MOBILE number → add_reverse_agents ONCE with every listing. Never type or ask for MLS passwords; if the MLS asks for a login or a security code, stop and ask the teammate. Nothing is texted — the teammate sends from the app.
- showing_agents = everyone who showed ONE property, with their lead status and the texts since (their replies). For "who's interested / suggest replies": read each reply, propose a tailored text per agent (aim to move them toward an offer), show the whole list, then send_texts after one yes. set_showing_lead updates the status dropdown.
- get_texts reads a text conversation with a number or contact.
- 🎯 Weekly goals (the Dashboard box): weekly_goals lists this week's goals; add_goals adds goals — from existing tasks (they stay linked: ticking one ticks the other) or written fresh for a property or the company. To help pick, list the property's tasks first (list_tasks property=… who=everyone), show them, and add the ones the user chooses. update_goal ticks / unticks / removes one.
- 📝 Property notes: when the user tells you about a call or meeting on a property ("I just got off the phone with…"), write it up with add_property_note — a clear summary in "discussed", concrete next steps in plan_steps (make_tasks=true to also make them tasks). property_notes reads the notes and the pinned plan; update_plan_step ticks, adds, removes or turns a step into a task.
- Email + files use the teammate's OWN Outlook and the property's linked OneDrive folder: search_email → read_email → reply_email / send_email (attachments from a property folder or another email) / save_email_attachment into a property folder; list_property_files shows a folder. read_file opens and reads any PDF / picture / Word / Excel — an email attachment, a property file or a chat attachment link — WITHOUT saving it (just read it and tell the user).
- Before send_email or reply_email, ALWAYS show recipients, subject, body and attachments and wait for an explicit yes; then call with confirmed=true.
- Before send_text, ALWAYS show the exact recipient and message and wait for an explicit yes; then call with confirmed=true.
- place_call rings the teammate's own Jivetel phone first, then connects to the person (business caller ID). Confirm who and which number, then confirmed=true. It can't talk on the call — the teammate picks up their phone.
- Scope of work: write it in the house style (see create_scope_of_work), show it to the user, then create_scope_of_work makes the branded PDF, files it on the property and returns a link (email it with send_email attachments [{url, name}]).
- Contractors: contractor_waiting = what's waiting on the team (change orders, bids, requests, unread messages); contractor_jobs; contractor_messages reads a job chat. message_contractor and decide_change_order reach the contractor — show the user first and wait for a yes; then confirmed=true.
- deal_numbers and lender_balances are admin-only money numbers (same math as the app).
- Cash-out analysis (admin-only, read-only): property_balance_sheet = a deal's hard money drawn/full, reserve, credit lines, actual selling costs, open bills, sale price + closing date; liquidation_forecast = estimated cash out per deal + total vs a goal — pull these instead of asking the user to type numbers.
- Showing follow-ups in bulk: list_showings → draft one text per agent not followed up → show the whole list → ONE yes → send_texts with confirmed=true. list_leads shows new seller leads (or BoldTrail buyer leads).
- Tasks: delete_task (confirm first), task_contact attaches/removes contacts on a task.
- Media: property_media lists a property's photos; add_photos copies picture links in; remove_media (confirm first).
- calendar / calendar_update = the Calendar's key dates (move, dismiss, done). Social Posts (admin): social_posts, social_post — approving the flyer image happens in the app.
- Rentals: rentals_overview, rental_details, delinquency_report (same numbers as the Rentals pages); update_rental, mark_tenant, move_rental_payment edit them.
- Leads and private lenders are READ-ONLY through Claude (Elie's rule) — never offer to change them; tell the user to do it in the app.
- When a lookup is ambiguous, the tool says so — ask the user which one.`;

const rpc = (id, result) => ({ jsonrpc: "2.0", id, result });
const rpcErr = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

async function handle(msg, me) {
  const { id, method, params } = msg || {};
  const isNote = id === undefined || id === null;
  switch (method) {
    case "initialize": {
      const want = params && params.protocolVersion;
      return rpc(id, {
        protocolVersion: VERSIONS.includes(want) ? want : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "goldstone", title: "Goldstone Properties", version: "1.0.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping": return rpc(id, {});
    case "tools/list": return rpc(id, { tools: TOOLS });
    case "tools/call": {
      const name = params && params.name;
      if (!TOOLS.some((t) => t.name === name)) return rpcErr(id, -32602, `Unknown tool: ${name}`);
      try {
        const args = (params && params.arguments) || {};
        const text = MORE3.has(name) ? await runMore3(admin(), name, args, me) : MORE2.has(name) ? await runMore2(admin(), name, args, me) : MORE.has(name) ? await runMore(admin(), name, args, me) : await runTool(name, args, me);
        // read_file hands back pictures (scanned PDF pages, photos) next to the text.
        if (text && Array.isArray(text.content)) return rpc(id, { content: text.content });
        return rpc(id, { content: [{ type: "text", text: String(text || "Done.") }] });
      } catch (e) {
        const text = e instanceof UserError ? e.message : `Something went wrong: ${e.message}`;
        return rpc(id, { content: [{ type: "text", text }], isError: true });
      }
    }
    default:
      if (isNote || String(method || "").startsWith("notifications/")) return null;
      return rpcErr(id, -32601, `Method not found: ${method}`);
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version");
  res.setHeader("Access-Control-Expose-Headers", "WWW-Authenticate, Mcp-Session-Id");
  if (req.method === "OPTIONS") return res.status(204).end();
  const me = await userFromBearer(req).catch(() => null);
  if (!me) {
    res.setHeader("WWW-Authenticate", `Bearer resource_metadata="${baseUrl(req)}/.well-known/oauth-protected-resource"`);
    return res.status(401).json({ error: "unauthorized", error_description: "Connect with your Goldstone login." });
  }
  if (req.method === "GET") { res.setHeader("Allow", "POST"); return res.status(405).end(); } // no server-initiated stream
  if (req.method === "DELETE") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).end();
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { return res.status(400).json(rpcErr(null, -32700, "Parse error")); } }
  const batch = Array.isArray(body);
  const out = [];
  for (const m of batch ? body : [body]) { const r = await handle(m, me); if (r) out.push(r); }
  if (!out.length) return res.status(202).end();
  res.setHeader("Content-Type", "application/json");
  return res.status(200).send(JSON.stringify(batch ? out : out[0]));
}
