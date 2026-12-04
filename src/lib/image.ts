// Shrink big images in the browser before upload (serverless request bodies are capped at ~4.5MB on Vercel).
export const MAX_UPLOAD = 4 * 1024 * 1024;

export async function shrinkImage(file: File, maxBytes = MAX_UPLOAD - 200_000): Promise<File> {
  if (file.size <= maxBytes || file.type === "image/gif") return file;
  const bitmap = await createImageBitmap(file);
  let maxDim = 2560;
  let quality = 0.86;
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", quality));
      if (blob && blob.size <= maxBytes) return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", { type: "image/webp" });
      maxDim = Math.round(maxDim * 0.8);
      quality = Math.max(0.6, quality - 0.08);
    }
  } finally {
    bitmap.close();
  }
  return file; // the server will reject it with a clear message
}

/**
 * Turn any picked image (PNG, JPEG, WebP, GIF, SVG…) into a small square WebP for a project logo.
 * Square-ish images are cropped to fill; very wide or tall ones are fitted whole on a transparent square.
 */
export async function makeLogo(file: File, px = 128): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || px;
    const h = img.naturalHeight || px;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    const ratio = Math.max(w, h) / Math.min(w, h);
    const scale = ratio > 1.6 ? px / Math.max(w, h) : px / Math.min(w, h); // fit vs fill
    const dw = w * scale;
    const dh = h * scale;
    ctx.drawImage(img, (px - dw) / 2, (px - dh) / 2, dw, dh);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.9));
    if (!blob) throw new Error("Couldn't read that image");
    const type = blob.type || "image/webp";
    return new File([blob], "logo." + type.split("/")[1], { type });
  } catch {
    throw new Error("Couldn't read that image");
  } finally {
    URL.revokeObjectURL(url);
  }
}
