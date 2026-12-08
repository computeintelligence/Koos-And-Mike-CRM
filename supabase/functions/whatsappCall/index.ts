import { db, json, requireUser, serve } from "../_shared/supabase.ts";

// WhatsApp Business Calling API (Meta). Uses the same credentials as whatsappSend:
//   WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID
// The number must have Calling switched on in WhatsApp Manager and the "calls"
// webhook field subscribed. Until it does, Meta answers with a calling error and
// this function reports it as the missing prerequisite instead of pretending the
// messaging token can place calls on its own.
const GRAPH = "https://graph.facebook.com/v21.0";

const normalizePhone = (raw: string | null | undefined) => {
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

const CALL_ERRORS: Record<number, string> = {
  138006: "This contact has not allowed calls from this WhatsApp number yet.",
  138013: "WhatsApp calling is not available for this contact's country.",
  138037: "The calling limit for this WhatsApp number has been reached for today.",
};

async function graph(path: string, init: RequestInit = {}) {
  const creds = credentials()!;
  const res = await fetch(`${GRAPH}/${creds.phoneId}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${creds.token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const data: any = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

const friendly = (message: string) =>
  /calling api not enabled|calling is not enabled/i.test(message)
    ? "WhatsApp calling isn't switched on for this number yet."
    : message;

const failure = (status: number, data: any) => {
  const code = Number(data?.error?.code) || null;
  const raw = String(data?.error?.message ?? "");
  return {
    ok: false,
    code,
    reason: (code && CALL_ERRORS[code]) || friendly(raw) || `WhatsApp calling failed (${status})`,
    detail: raw || null,
  };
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
  const action = String(body.action || "permissions");
  const to = normalizePhone(body.to);
  const sb = db();

  // Switch calling on for the number with the same token that sends messages.
  // Meta only allows it once the number has a 2,000-message limit; until then the
  // settings call answers #141000 and the reason names the current limit.
  if (action === "enable") {
    const { ok, status, data } = await graph("/settings", {
      method: "POST",
      body: JSON.stringify({
        calling: {
          status: "ENABLED",
          call_icon_visibility: "DEFAULT",
          video: { status: "ENABLED" },
          call_permission_mode: "ALLOW_UNLESS_PERMISSION_REVOKED",
        },
      }),
    });
    if (ok) return json({ ok: true, enabled: true });
    const result = failure(status, data);
    if (result.code === 141000) {
      const limit = await graph("?fields=messaging_limit_tier");
      const tier = String(limit.data?.messaging_limit_tier ?? "");
      const raw = tier.replace(/^TIER_/, "");
      const size = raw && raw !== "UNLIMITED"
        ? (raw.endsWith("K") ? Number(raw.slice(0, -1)) * 1000 : Number(raw))
        : NaN;
      return json({
        ok: false,
        code: result.code,
        tier: tier || null,
        reason: Number.isFinite(size)
          ? `WhatsApp only switches on calling for numbers with a 2,000-message limit — this number is on ${size.toLocaleString("en-US")}.`
          : "WhatsApp won't switch on calling for this number yet; it needs a 2,000-message limit first.",
      });
    }
    return json(result);
  }

  // Can this number call the contact, and has the contact allowed calls?
  if (action === "permissions") {
    if (!to) return json({ error: "A contact phone number is required" }, 400);
    const { ok, status, data } = await graph(`/call_permissions?user_wa_id=${encodeURIComponent(to)}`);
    if (!ok) return json({ available: false, reason: failure(status, data).reason });
    const startCall = (data?.actions ?? []).find((item: any) => item.action_name === "start_call");
    return json({
      available: true,
      permission: data?.permission?.status ?? "unknown",
      expires_at: data?.permission?.expiration_time ?? null,
      can_start: startCall ? !!startCall.can_perform_action : data?.permission?.status === "granted",
    });
  }

  // Place the call: the browser sends a WebRTC SDP offer, Meta answers by webhook.
  if (action === "start") {
    const sdp = String(body.sdp ?? "");
    if (!to || !sdp) return json({ error: "A contact and a call offer are required" }, 400);
    const { ok, status, data } = await graph("/calls", {
      method: "POST",
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        action: "connect",
        session: { sdp_type: "offer", sdp },
        biz_opaque_callback_data: crypto.randomUUID().slice(0, 16),
      }),
    });
    if (!ok) return json(failure(status, data));
    const callId = data?.calls?.[0]?.id as string | undefined;
    if (!callId) return json({ ok: false, reason: "WhatsApp did not return a call id." });
    await sb.from("whatsapp_calls").insert({
      call_id: callId,
      phone: to,
      lead_id: body.lead_id ?? null,
      status: "connecting",
      created_by: user.id,
    });
    return json({ ok: true, call_id: callId });
  }

  if (action === "terminate") {
    const callId = String(body.call_id ?? "");
    if (!callId) return json({ error: "A call id is required" }, 400);
    const { ok, status, data } = await graph("/calls", {
      method: "POST",
      body: JSON.stringify({ messaging_product: "whatsapp", call_id: callId, action: "terminate" }),
    });
    await sb
      .from("whatsapp_calls")
      .update({ status: "terminated", ended_at: new Date().toISOString(), error: ok ? null : failure(status, data).reason })
      .eq("call_id", callId);
    return json(ok ? { ok: true } : failure(status, data));
  }

  return json({ error: `Unknown action: ${action}` }, 400);
});
