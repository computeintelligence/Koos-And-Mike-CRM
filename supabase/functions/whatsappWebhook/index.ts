import { db } from "../_shared/supabase.ts";
import { findVehicleImage } from "../_shared/vehicleImage.ts";

// Inbound WhatsApp Cloud API webhook.
//   GET  — Meta verification handshake (WHATSAPP_VERIFY_TOKEN)
//   POST — incoming messages: logged against the lead, unknown numbers become a new lead,
//          and the chatbot sends an automatic reply.
// Optional: WHATSAPP_APP_SECRET enables X-Hub-Signature-256 verification.
const GRAPH = "https://graph.facebook.com/v21.0";

const normalizePhone = (raw: string | null | undefined) => {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0")) return `27${digits.slice(1)}`;
  if (digits.length <= 9) return `27${digits}`;
  return digits;
};

const autoReply = (name: string) =>
  `Thanks ${name || "there"}! Your message has been received — a Koos & Mike consultant will reply shortly.`;

const signatureValid = async (raw: string, header: string | null) => {
  const secret = Deno.env.get("WHATSAPP_APP_SECRET");
  if (!secret) return true;
  if (!header?.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw));
  const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex === header.slice(7);
};

async function sendReply(to: string, text: string) {
  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  if (!token || !phoneId) return null;
  const res = await fetch(`${GRAPH}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { preview_url: false, body: text } }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("WhatsApp reply failed:", data?.error?.message || res.status);
    return null;
  }
  return (data?.messages?.[0]?.id as string) ?? null;
}

// Sends the lead's car photo with the reply as its caption.
async function sendImage(to: string, link: string, caption: string) {
  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  if (!token || !phoneId) return null;
  const res = await fetch(`${GRAPH}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "image",
      image: { link, caption },
    }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("WhatsApp image reply failed:", data?.error?.message || res.status);
    return null;
  }
  return (data?.messages?.[0]?.id as string) ?? null;
}

async function handleMessage(value: any) {
  // Only the connected business number uses the bot. Messages delivered for any
  // other number (e.g. the old 063 820 8231 line) are ignored, so they are never
  // answered from the new number.
  const connectedNumber = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const receivedOn = value?.metadata?.phone_number_id;
  if (connectedNumber && receivedOn && receivedOn !== connectedNumber) return;

  const sb = db();
  const contacts = value?.contacts ?? [];
  const contactName = contacts[0]?.profile?.name ?? "";

  for (const message of value?.messages ?? []) {
    const phone = normalizePhone(message.from);
    if (!phone) continue;
    const text: string =
      message.text?.body ??
      message.button?.text ??
      message.interactive?.button_reply?.title ??
      message.interactive?.list_reply?.title ??
      "";

    // Meta retries webhooks — the unique wa_message_id makes this idempotent.
    const { data: inserted } = await sb
      .from("whatsapp_messages")
      .upsert(
        { phone, direction: "in", body: text || `[${message.type}]`, status: "received", wa_message_id: message.id },
        { onConflict: "wa_message_id", ignoreDuplicates: true },
      )
      .select("id");
    if (!inserted?.length) continue;

    const last9 = phone.slice(-9);
    const { data: existing } = await sb
      .from("leads")
      .select("id, lead_name, car_interested")
      .ilike("phone", `%${last9}%`)
      .limit(1);
    let lead = existing?.[0] ?? null;

    if (!lead) {
      const { data: created } = await sb
        .from("leads")
        .insert({
          lead_name: contactName || `+${phone}`,
          phone: `+${phone}`,
          status: "New",
          source: "WhatsApp",
          assigned_consultant: "Unassigned",
          notes: "Created automatically from an inbound WhatsApp message.",
        })
        .select("id, lead_name, car_interested")
        .single();
      lead = created ?? null;
    }

    if (!lead) continue;
    await sb.from("whatsapp_messages").update({ lead_id: lead.id }).eq("wa_message_id", message.id);

    const reply = autoReply(lead.lead_name || contactName);
    // Show the car photo only if the customer has not already received it
    // (the welcome template or an earlier reply may have sent it).
    const { data: imageSent } = await sb
      .from("whatsapp_messages")
      .select("id")
      .eq("lead_id", lead.id)
      .eq("direction", "out")
      .or("template_name.not.is.null,body.like.Here's a picture of%")
      .limit(1);
    const car = String(lead.car_interested ?? "").trim();
    const image = car && !imageSent?.length ? await findVehicleImage(sb, car) : "";
    const caption = image ? `Here's a picture of the ${car} you enquired about.\n\n${reply}` : reply;
    let body = reply;
    let waId = image ? await sendImage(phone, image, caption) : null;
    if (waId) body = caption;
    if (!waId) waId = await sendReply(phone, reply);
    await sb.from("whatsapp_messages").insert({
      lead_id: lead.id,
      phone,
      direction: "out",
      body,
      status: waId ? "sent" : "failed",
      wa_message_id: waId,
      error: waId ? null : "Auto-reply could not be sent",
    });
  }

  // Delivery receipts for messages we sent. Meta accepts a message and can still
  // fail it afterwards (e.g. it could not download the template image), so the
  // reason it reports is kept — otherwise the inbox can only say "failed".
  for (const status of value?.statuses ?? []) {
    const failure = Array.isArray(status.errors) ? status.errors[0] : null;
    const reason = failure
      ? [failure.message || failure.title, failure.error_data?.details].filter(Boolean).join(" — ")
      : "";
    await sb
      .from("whatsapp_messages")
      .update(reason ? { status: status.status, error: reason } : { status: status.status })
      .eq("wa_message_id", status.id);
  }
}

// Calling API events: "connect" carries the SDP answer the browser needs to
// finish the WebRTC handshake, and the status events follow the call's life.
async function handleCalls(value: any) {
  const sb = db();

  for (const call of value?.calls ?? []) {
    const callId = call?.id;
    if (!callId) continue;
    const patch: Record<string, unknown> = {};
    if (call.event === "connect") {
      patch.status = "connecting";
      if (call.session?.sdp) patch.sdp_answer = call.session.sdp;
    } else if (call.event === "terminate") {
      patch.status = "terminated";
      patch.ended_at = new Date().toISOString();
    }
    if (!Object.keys(patch).length) continue;

    const { data: existing } = await sb.from("whatsapp_calls").select("id").eq("call_id", callId).limit(1);
    if (existing?.length) {
      await sb.from("whatsapp_calls").update(patch).eq("call_id", callId);
    } else {
      await sb.from("whatsapp_calls").insert({
        call_id: callId,
        phone: normalizePhone(call.to || call.from),
        direction: call.direction === "USER_INITIATED" ? "user_initiated" : "business_initiated",
        status: String(patch.status ?? "connecting"),
        sdp_answer: patch.sdp_answer ?? null,
      });
    }
  }

  for (const status of value?.statuses ?? []) {
    if (!status?.id) continue;
    const failure = Array.isArray(status.errors) ? status.errors[0] : null;
    const state = String(status.status ?? "").toLowerCase();
    const patch: Record<string, unknown> = { status: state };
    if (failure) {
      patch.error = [failure.message || failure.title, failure.error_data?.details].filter(Boolean).join(" — ");
    }
    if (["terminated", "rejected", "failed", "completed"].includes(state)) {
      patch.ended_at = new Date().toISOString();
    }
    await sb.from("whatsapp_calls").update(patch).eq("call_id", status.id);
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    const verifyToken = Deno.env.get("WHATSAPP_VERIFY_TOKEN");
    if (url.searchParams.get("hub.mode") === "subscribe" && verifyToken && url.searchParams.get("hub.verify_token") === verifyToken) {
      return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
    }
    return new Response("Forbidden", { status: 403 });
  }

  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const raw = await req.text();
  if (!(await signatureValid(raw, req.headers.get("x-hub-signature-256")))) {
    return new Response("Invalid signature", { status: 401 });
  }

  try {
    const payload = JSON.parse(raw || "{}");
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field === "messages") await handleMessage(change.value);
        if (change.field === "calls") await handleCalls(change.value);
      }
    }
  } catch (error) {
    console.error("WhatsApp webhook error:", error);
  }

  return new Response("ok", { status: 200 });
});
