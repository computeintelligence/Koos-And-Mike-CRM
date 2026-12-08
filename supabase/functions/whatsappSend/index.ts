import { db, json, requireUser, serve } from "../_shared/supabase.ts";
import { findVehicleImage } from "../_shared/vehicleImage.ts";

// WhatsApp Business Cloud API (Meta). Credentials live in the function secrets:
//   WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID
// Optional: WHATSAPP_TEMPLATE_NAME / WHATSAPP_TEMPLATE_LANG for business-initiated
// messages outside the 24-hour customer service window.
const GRAPH = "https://graph.facebook.com/v21.0";
// Outside the 24-hour customer service window WhatsApp only accepts a template that
// is approved on the business account. "lead_outreach" was never created there, so
// every reply to a lead who had not messaged in the last 24 hours failed with #132001.
// The approved welcome template (image header + name/vehicle body) is the one we can send.
const DEFAULT_TEMPLATE = Deno.env.get("WHATSAPP_TEMPLATE_NAME") || "lead_welcome";
const DEFAULT_LANG = Deno.env.get("WHATSAPP_TEMPLATE_LANG") || "en_US";
// Meta reports #132001 when the template exists only under another English variant.
const TEMPLATE_LANGS = [...new Set([DEFAULT_LANG, "en"])];
const FALLBACK_IMAGE = `${Deno.env.get("SUPABASE_URL") ?? ""}/storage/v1/object/public/app-assets/km-logo.png`;
const WINDOW_MS = 24 * 60 * 60 * 1000;

type Recipient = {
  lead_id: string | null;
  phone: string;
  name?: string | null;
  vehicle?: string | null;
};

export const normalizePhone = (raw: string | null | undefined) => {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return `27${digits.slice(1)}`;
  if (digits.length <= 9) return `27${digits}`;
  return digits;
};

const credentials = () => {
  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  if (!token || !phoneId) return null;
  return { token, phoneId };
};

async function postMessage(payload: Record<string, unknown>) {
  const creds = credentials();
  if (!creds) throw new Error("WhatsApp is not configured");
  const res = await fetch(`${GRAPH}/${creds.phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${creds.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `WhatsApp API error (${res.status})`);
  return (data?.messages?.[0]?.id as string) ?? null;
}

const sendText = (to: string, text: string) =>
  postMessage({ to, type: "text", text: { preview_url: false, body: text } });

// Template parameters cannot be empty or contain line breaks.
const clean = (value: unknown, fallback: string) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  return text || fallback;
};

// Shape of the approved template: an image header plus [name, vehicle] body params.
const sendTemplate = (to: string, name: string, lang: string, params: string[], image: string) =>
  postMessage({
    to,
    type: "template",
    template: {
      name,
      language: { code: lang },
      components: [
        { type: "header", parameters: [{ type: "image", image: { link: image } }] },
        { type: "body", parameters: params.map((text) => ({ type: "text", text })) },
      ],
    },
  });

// The template may be registered under only one English variant, so retry the other.
async function sendTemplateWithFallback(to: string, name: string, langs: string[], params: string[], image: string) {
  let lastError = "";
  for (const lang of langs) {
    try {
      return { waId: await sendTemplate(to, name, lang, params, image), lang };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (!lastError.includes("132001")) break;
    }
  }
  throw new Error(lastError);
}

// Voice notes: WhatsApp only accepts aac / mp4 / mpeg / amr / ogg audio.
// Browsers that record webm (Chrome) get the file delivered as a document instead.
const AUDIO_TYPES = new Set(["audio/aac", "audio/mp4", "audio/mpeg", "audio/amr", "audio/ogg"]);

async function uploadMedia(bytes: Uint8Array, mime: string, filename: string) {
  const creds = credentials();
  if (!creds) throw new Error("WhatsApp is not configured");
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", mime);
  form.append("file", new Blob([bytes], { type: mime }), filename);
  const res = await fetch(`${GRAPH}/${creds.phoneId}/media`, {
    method: "POST",
    headers: { Authorization: `Bearer ${creds.token}` },
    body: form,
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `WhatsApp media upload failed (${res.status})`);
  return String(data.id);
}

const decodeBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

const sendAudio = (to: string, mediaId: string) =>
  postMessage({ to, type: "audio", audio: { id: mediaId } });

const sendDocument = (to: string, mediaId: string, filename: string) =>
  postMessage({ to, type: "document", document: { id: mediaId, filename } });

const hasOpenWindow = async (sb: ReturnType<typeof db>, phone: string) => {
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { data } = await sb
    .from("whatsapp_messages")
    .select("id")
    .eq("phone", phone)
    .eq("direction", "in")
    .gte("created_at", since)
    .limit(1);
  return !!data?.length;
};

serve(async (req) => {
  const user = await requireUser(req);
  if (!user) return json({ error: "Authentication required" }, 401);

  if (!credentials()) {
    return json(
      { error: "WhatsApp is not connected yet. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in the app secrets." },
      400,
    );
  }

  const body = await req.json().catch(() => ({}));
  const text = String(body.text ?? "").trim();
  const audioBase64 = typeof body.audio_base64 === "string" ? body.audio_base64 : "";
  const audioMime = String(body.audio_mime || "audio/webm").split(";")[0].trim().toLowerCase();
  const audioSeconds = Math.max(0, Math.round(Number(body.audio_seconds) || 0));
  if (!text && !audioBase64) return json({ error: "Message text is required" }, 400);
  if (audioBase64.length > 12_000_000) return json({ error: "Voice note is too long to send." }, 400);

  const sb = db();
  const recipients: Recipient[] = [];

  const leadIds: string[] = Array.isArray(body.lead_ids) ? body.lead_ids.slice(0, 50) : [];
  if (leadIds.length) {
    const { data: leads } = await sb.from("leads").select("id, lead_name, phone, car_interested").in("id", leadIds);
    for (const lead of leads ?? []) {
      if (lead.phone) {
        recipients.push({
          lead_id: lead.id,
          phone: lead.phone,
          name: lead.lead_name,
          vehicle: lead.car_interested,
        });
      }
    }
  }
  if (body.to) {
    let name = body.name ?? null;
    let vehicle: string | null = null;
    if (body.lead_id) {
      const { data: lead } = await sb
        .from("leads")
        .select("lead_name, car_interested")
        .eq("id", body.lead_id)
        .maybeSingle();
      name = name ?? lead?.lead_name ?? null;
      vehicle = lead?.car_interested ?? null;
    }
    recipients.push({ lead_id: body.lead_id ?? null, phone: String(body.to), name, vehicle });
  }

  if (!recipients.length) return json({ error: "No recipients with a phone number" }, 400);

  const templateName = String(body.template_name || DEFAULT_TEMPLATE);
  const templateLang = String(body.template_lang || DEFAULT_LANG);
  const results: Array<{ phone: string; lead_id: string | null; ok: boolean; mode?: string; error?: string }> = [];

  for (const recipient of recipients) {
    const phone = normalizePhone(recipient.phone);
    if (!phone) {
      results.push({ phone: recipient.phone, lead_id: recipient.lead_id, ok: false, error: "Invalid phone number" });
      continue;
    }
    const storedBody = audioBase64 ? "🎤 Voice message" : text;
    try {
      if (audioBase64) {
        if (!(await hasOpenWindow(sb, phone))) {
          throw new Error("Voice notes can only be sent within 24 hours of the customer's last message.");
        }
        const extension = audioMime.split("/")[1] || "webm";
        const mediaId = await uploadMedia(decodeBase64(audioBase64), audioMime, `voice-note.${extension}`);
        const waId = AUDIO_TYPES.has(audioMime)
          ? await sendAudio(phone, mediaId)
          : await sendDocument(phone, mediaId, `voice-note.${extension}`);
        await sb.from("whatsapp_messages").insert({
          lead_id: recipient.lead_id,
          phone,
          direction: "out",
          body: `🎤 Voice message (${Math.floor(audioSeconds / 60)}:${String(audioSeconds % 60).padStart(2, "0")})`,
          status: "sent",
          wa_message_id: waId,
        });
        results.push({ phone, lead_id: recipient.lead_id, ok: true, mode: "audio" });
        continue;
      }
      const open = await hasOpenWindow(sb, phone);
      const useTemplate = body.mode === "template" || (body.mode !== "text" && !open);
      if (useTemplate) {
        const vehicle = clean(recipient.vehicle, "the vehicle you enquired about");
        const params = [clean(String(recipient.name ?? "").trim().split(" ")[0], "there"), vehicle];
        const image = (await findVehicleImage(sb, recipient.vehicle)) || FALLBACK_IMAGE;
        const langs = [...new Set([templateLang, ...TEMPLATE_LANGS])];
        const { waId, lang } = await sendTemplateWithFallback(phone, templateName, langs, params, image);
        await sb.from("whatsapp_messages").insert({
          lead_id: recipient.lead_id,
          phone,
          direction: "out",
          body: `Welcome message (${templateName}/${lang}) — ${vehicle}`,
          template_name: templateName,
          status: "sent",
          wa_message_id: waId,
        });
        results.push({ phone, lead_id: recipient.lead_id, ok: true, mode: "template" });
        continue;
      }
      const waId = await sendText(phone, text);
      await sb.from("whatsapp_messages").insert({
        lead_id: recipient.lead_id,
        phone,
        direction: "out",
        body: text,
        status: "sent",
        wa_message_id: waId,
      });
      results.push({ phone, lead_id: recipient.lead_id, ok: true, mode: "text" });
    } catch (error) {
      let message = error instanceof Error ? error.message : String(error);
      if (message.includes("132001")) {
        message = `No approved WhatsApp template (“${templateName}”) is available on this WhatsApp account, and free-form messages are only allowed within 24 hours of the customer's last message.`;
      }
      await sb.from("whatsapp_messages").insert({
        lead_id: recipient.lead_id,
        phone,
        direction: "out",
        body: storedBody,
        status: "failed",
        error: message,
      });
      results.push({ phone, lead_id: recipient.lead_id, ok: false, error: message });
    }
  }

  const sent = results.filter((r) => r.ok).length;
  return json({ total: results.length, sent, failed: results.length - sent, results });
});
