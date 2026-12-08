// Shared brand palette and logo loading for exported inventory reports
// (Excel workbook and PDF). Colours are ARGB so ExcelJS can use them directly.

export const BRAND = {
  charcoal: "FF141414",
  ink: "FF17130A",
  gold: "FFE3A008",
  goldLight: "FFFFC145",
  goldDeep: "FFB36F00",
  cream: "FFFFFDF8",
  warm: "FFF7F1E3",
  white: "FFFFFFFF",
  line: "FFE8DEC4",
  muted: "FF6F6A5C",
};

// Public logo asset (same file the CRM header uses). The URL is derived from
// the build environment, never hardcoded.
const env = import.meta.env || {};

export const DEFAULT_LOGO_URL = env.VITE_SUPABASE_URL
  ? `${String(env.VITE_SUPABASE_URL).replace(/\/+$/, "")}/storage/v1/object/public/app-assets/km-logo-round.png`
  : "";

export const fetchLogoBase64 = async (url) => {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    const chunk = 0x8000;
    for (let index = 0; index < bytes.length; index += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(index, index + chunk));
    }
    return `data:image/png;base64,${btoa(binary)}`;
  } catch {
    return null;
  }
};
