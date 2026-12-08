import { supabase } from "@/api/supabaseClient";
import { optimizeImageFile } from "@/lib/imageOptimize";

// Auto Trader paperwork (invoices, reports) is internal, so the bucket is
// private and every preview/download goes through a short-lived signed URL.
export const AUTOTRADER_BUCKET = "autotrader-files";
export const AUTOTRADER_MAX_BYTES = 20 * 1024 * 1024;

const THUMB_MAX_PX = 480;

// The grid only shows small tiles, so photos get a lightweight copy next to
// the original — the full-size file is never downloaded just to fill a tile.
export async function makeAutoTraderThumb(blob) {
  if (!blob?.type?.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, THUMB_MAX_PX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.72));
  } catch {
    return null;
  }
}

export async function uploadAutoTraderThumb(vehicleId, blob) {
  const path = `${vehicleId}/photos/thumbs/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(AUTOTRADER_BUCKET).upload(path, blob, {
    upsert: true,
    contentType: "image/jpeg",
    cacheControl: "31536000",
  });
  if (error) throw error;
  return path;
}

export async function uploadAutoTraderFile(vehicleId, kind, file) {
  // Photos are shrunk on the device first so a phone-sized original does not
  // have to travel at full resolution before it can be seen.
  const isPhoto = kind === "photos" || kind === "detailing";
  const source = isPhoto ? await optimizeImageFile(file, { maxPx: 2000, quality: 0.85 }) : file;
  const extension = (source.name?.split(".").pop() || "bin").toLowerCase();
  const path = `${vehicleId}/${kind}/${crypto.randomUUID()}.${extension}`;
  const thumbBlob = kind === "photos" || kind === "detailing" ? await makeAutoTraderThumb(source) : null;
  const [{ error }, thumb] = await Promise.all([
    supabase.storage.from(AUTOTRADER_BUCKET).upload(path, source, {
      upsert: true,
      contentType: source.type || undefined,
      cacheControl: "31536000",
    }),
    thumbBlob ? uploadAutoTraderThumb(vehicleId, thumbBlob).catch(() => null) : null,
  ]);
  if (error) throw error;
  return { path, name: file.name, size: source.size, type: source.type || "", ...(thumb ? { thumb } : {}) };
}

export async function removeAutoTraderFile(path) {
  const { error } = await supabase.storage.from(AUTOTRADER_BUCKET).remove([path]);
  if (error) throw error;
}

export async function removeAutoTraderFiles(paths) {
  if (!paths.length) return;
  const { error } = await supabase.storage.from(AUTOTRADER_BUCKET).remove(paths);
  if (error) throw error;
}

// path -> signed url for the files shown on screen
// Saves every file in a section to the device, one after the other.
export async function downloadAutoTraderFiles(files) {
  const signed = await autotraderSignedUrls(files.map((file) => file.path));
  for (const file of files) {
    const url = signed[file.path];
    if (!url) continue;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not download ${file.name}`);
    const href = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = href;
    link.download = file.name || file.path.split("/").pop();
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 5000);
  }
  return files.length;
}

export async function autotraderSignedUrls(paths) {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from(AUTOTRADER_BUCKET).createSignedUrls(paths, 3600);
  if (error) throw error;
  return Object.fromEntries((data || []).filter((item) => item.signedUrl).map((item) => [item.path, item.signedUrl]));
}

export const formatFileSize = (bytes) => {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
