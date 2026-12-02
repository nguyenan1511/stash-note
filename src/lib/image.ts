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
