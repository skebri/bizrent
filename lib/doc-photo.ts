/**
 * Finds the vehicle photo inside an uploaded quote, in the browser, so an offer built from a dealer's
 * document does not end up without a picture. It looks at the pictures embedded in a PDF or Word file
 * and takes the largest one that has the shape of a photo; logos, stamps and banners are skipped by size
 * and proportion. Returns a JPEG data URL, or null when the document holds no usable picture
 * (for example a scanned PDF whose only image is the page itself).
 */

const MAX_SIDE = 1600;

async function toPhoto(blob: Blob): Promise<{ url: string; area: number } | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return null;
  }
  const { width, height } = bitmap;
  const ratio = width / height;
  // A car photo is landscape and reasonably large. A full scanned page is portrait and is not one.
  if (width < 320 || height < 200 || ratio < 1.05 || ratio > 2.6) return null;
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { url: canvas.toDataURL("image/jpeg", 0.88), area: width * height };
}

function indexOf(bytes: Uint8Array, pattern: number[], from: number): number {
  outer: for (let i = from; i <= bytes.length - pattern.length; i++) {
    for (let j = 0; j < pattern.length; j++) if (bytes[i + j] !== pattern[j]) continue outer;
    return i;
  }
  return -1;
}

const ENDSTREAM = [...new TextEncoder().encode("endstream")];

/** JPEG pictures are stored in a PDF as they are, so they can be cut out without reading the PDF structure. */
function pdfJpegs(bytes: Uint8Array): Blob[] {
  const found: Blob[] = [];
  let at = 0;
  while (found.length < 40) {
    const start = indexOf(bytes, [0xff, 0xd8, 0xff], at);
    if (start < 0) break;
    const end = indexOf(bytes, ENDSTREAM, start);
    if (end < 0) break;
    if (end - start > 8_000) found.push(new Blob([bytes.slice(start, end)], { type: "image/jpeg" }));
    at = end + ENDSTREAM.length;
  }
  return found;
}

async function docxImages(buffer: ArrayBuffer): Promise<Blob[]> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(buffer);
  const files = Object.values(zip.files).filter((f) => /^word\/media\/.+\.(jpe?g|png)$/i.test(f.name)).slice(0, 40);
  return Promise.all(files.map(async (f) => new Blob([await f.async("arraybuffer")], { type: /png$/i.test(f.name) ? "image/png" : "image/jpeg" })));
}

export async function photoFromDocument(file: File): Promise<string | null> {
  const ext = file.name.toLowerCase().split(".").pop();
  let candidates: Blob[] = [];
  try {
    if (file.type === "application/pdf" || ext === "pdf") candidates = pdfJpegs(new Uint8Array(await file.arrayBuffer()));
    else if (ext === "docx") candidates = await docxImages(await file.arrayBuffer());
  } catch {
    return null;
  }
  let best: { url: string; area: number } | null = null;
  for (const blob of candidates) {
    const photo = await toPhoto(blob);
    if (photo && (!best || photo.area > best.area)) best = photo;
  }
  return best?.url ?? null;
}
