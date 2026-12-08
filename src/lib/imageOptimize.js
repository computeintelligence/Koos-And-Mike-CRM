// Car photos come off a phone at 6–12 MB, which makes both the upload and the
// later page load slow. Shrinking them in the browser before they leave the
// device cuts the transfer to a few hundred KB without a visible difference
// on screen.
const DEFAULT_MAX_PX = 1800;
const DEFAULT_QUALITY = 0.82;
const SKIP_UNDER_BYTES = 900 * 1024;

export async function optimizeImageFile(file, { maxPx = DEFAULT_MAX_PX, quality = DEFAULT_QUALITY } = {}) {
  if (!file?.type?.startsWith("image/")) return file;
  if (file.type === "image/gif" || file.type === "image/svg+xml") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
    const alreadySmall = scale === 1 && file.size <= SKIP_UNDER_BYTES;
    if (alreadySmall) {
      bitmap.close?.();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    // A white base keeps transparent PNGs from turning black in the JPEG copy.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    const name = `${(file.name || "photo").replace(/\.[^.]+$/, "")}.jpg`;
    return new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified });
  } catch {
    // Formats the browser cannot decode (e.g. HEIC) go up untouched.
    return file;
  }
}

// Runs at most `limit` tasks at once, keeping a big batch of photos moving
// without saturating the connection.
export async function mapConcurrent(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}
