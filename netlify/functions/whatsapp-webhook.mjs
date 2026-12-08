// WhatsApp Cloud API webhook proxy.
//
// Meta is configured with an app-domain callback URL; this function forwards
// the request to the Supabase edge function `whatsappWebhook`, keeping the raw
// body and the X-Hub-Signature-256 header intact so the signature check there
// still passes.
//
// The upstream address is read from the environment at runtime instead of being
// written into netlify.toml: Netlify's secret scanning fails a deploy when a
// secret value (CALLBACK_URL is one) appears in any repository or build file.

const EDGE_FUNCTION_PATH = "/functions/v1/whatsappWebhook";

const upstreamUrl = () => {
  const configured = (process.env.CALLBACK_URL || "").trim();
  if (configured) return configured;
  const base = (process.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  return base ? `${base}${EDGE_FUNCTION_PATH}` : "";
};

export default async (request) => {
  const target = upstreamUrl();
  if (!target) {
    console.error("WhatsApp webhook proxy: CALLBACK_URL and VITE_SUPABASE_URL are both unset");
    return new Response("Webhook target is not configured", { status: 500 });
  }

  const { search } = new URL(request.url);
  const headers = new Headers(request.headers);
  ["host", "content-length", "accept-encoding", "connection"].forEach((name) => headers.delete(name));

  const body = request.method === "GET" || request.method === "HEAD"
    ? undefined
    : await request.arrayBuffer();

  const upstream = await fetch(`${target}${search}`, { method: request.method, headers, body });
  const payload = await upstream.arrayBuffer();

  return new Response(payload, {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") || "text/plain; charset=utf-8" },
  });
};
