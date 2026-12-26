/**
 * Makes sure the leaf photo sent to the backend is a plain JPEG or PNG.
 *
 * Many phone cameras save their ".jpg" photos as MPO (a JPEG with a second
 * picture inside), and photos saved from websites are often WebP, sometimes
 * with a ".jpg" name. The backend reads the real format and refuses both with
 * "Unsupported image format", so those are redrawn here as a plain JPEG at the
 * same size. Plain JPEG and PNG files are sent exactly as they are.
 */

const JPEG_QUALITY = 0.92;
/** Enough of the file to reach the JPEG segments that come before the picture data. */
const SNIFF_BYTES = 128 * 1024;

type Kind = "plain" | "redraw";

function isPng(head: Uint8Array): boolean {
  return head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
}

/** True when a JPEG carries an MPF (multi-picture) APP2 segment. */
function hasMultiPictureSegment(head: Uint8Array): boolean {
  let offset = 2;
  while (offset + 4 <= head.length && head[offset] === 0xff) {
    const marker = head[offset + 1];
    // Start of scan: the picture data begins, no more header segments.
    if (marker === 0xda) return false;
    const length = (head[offset + 2] << 8) | head[offset + 3];
    if (
      marker === 0xe2 &&
      head[offset + 4] === 0x4d && // M
      head[offset + 5] === 0x50 && // P
      head[offset + 6] === 0x46 && // F
      head[offset + 7] === 0x00
    ) {
      return true;
    }
    offset += 2 + length;
  }
  return false;
}

async function kindOf(file: File): Promise<Kind> {
  const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  if (isPng(head)) return "plain";
  if (head[0] === 0xff && head[1] === 0xd8) return hasMultiPictureSegment(head) ? "redraw" : "plain";
  return "redraw";
}

async function redrawAsJpeg(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no-canvas");
  // A transparent WebP would turn black as a JPEG.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
  if (!blob) throw new Error("no-jpeg");
  const base = file.name.replace(/\.[^./\\]+$/, "") || "leaf";
  return new File([blob], `${base}.jpg`, { type: "image/jpeg", lastModified: file.lastModified });
}

/**
 * The file to upload: the same file when it is already a plain JPEG or PNG,
 * otherwise a JPEG copy. If the browser cannot read the file at all, the
 * original is returned so the usual checks can say what is wrong with it.
 */
export async function normalizeImage(file: File): Promise<File> {
  try {
    return (await kindOf(file)) === "plain" ? file : await redrawAsJpeg(file);
  } catch {
    return file;
  }
}
