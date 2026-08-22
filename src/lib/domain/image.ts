import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES } from "@/lib/config/mural";
import { sanitizeSvg } from "@/lib/domain/svg";

export type ImageInspection = {
  mimeType: (typeof ALLOWED_IMAGE_TYPES)[number];
  width: number;
  height: number;
  sizeBytes: number;
  sanitizedSvg?: string;
};

type ImageInspectionResult =
  | { ok: true; image: ImageInspection }
  | { ok: false; message: string };

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

function matches(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function readUint24(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2];
}

function jpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9) continue;
    if (offset + 2 > bytes.length) return null;
    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;
    const isSizeMarker = (marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf);
    if (isSizeMarker && segmentLength >= 7) {
      return {
        height: (bytes[offset + 3] << 8) | bytes[offset + 4],
        width: (bytes[offset + 5] << 8) | bytes[offset + 6],
      };
    }
    offset += segmentLength;
  }
  return null;
}

function webpDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 30 || String.fromCharCode(...bytes.slice(0, 4)) !== "RIFF" || String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP") return null;
  const chunk = String.fromCharCode(...bytes.slice(12, 16));
  if (chunk === "VP8X") {
    return { width: 1 + readUint24(bytes, 24), height: 1 + readUint24(bytes, 27) };
  }
  if (chunk === "VP8 ") {
    const start = 26;
    if (bytes[start] !== 0x9d || bytes[start + 1] !== 0x01 || bytes[start + 2] !== 0x2a) return null;
    return { width: (bytes[start + 4] << 8) | bytes[start + 3], height: (bytes[start + 6] << 8) | bytes[start + 5] };
  }
  if (chunk === "VP8L" && bytes[20] === 0x2f) {
    const width = 1 + (((bytes[21] | (bytes[22] << 8)) & 0x3fff));
    const height = 1 + ((((bytes[22] >> 6) | (bytes[23] << 2) | ((bytes[24] & 0x3f) << 10)) & 0x3fff));
    return { width, height };
  }
  return null;
}

function svgDimensions(raw: string): { width: number; height: number } {
  const viewBox = raw.match(/\bviewBox\s*=\s*["']\s*[-+\d.]+\s+[-+\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (viewBox) return { width: Math.max(1, Math.round(Number(viewBox[1]))), height: Math.max(1, Math.round(Number(viewBox[2]))) };
  const width = Number(raw.match(/\bwidth\s*=\s*["']\s*([\d.]+)/i)?.[1] ?? 1000);
  const height = Number(raw.match(/\bheight\s*=\s*["']\s*([\d.]+)/i)?.[1] ?? 1000);
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
}

function extensionMime(name: string): string | null {
  const extension = name.toLowerCase().split(".").pop();
  return extension === "png" ? "image/png" : extension === "jpg" || extension === "jpeg" ? "image/jpeg" : extension === "webp" ? "image/webp" : extension === "svg" ? "image/svg+xml" : null;
}

export function inspectImage(bytes: Uint8Array, declaredType: string, fileName: string): ImageInspectionResult {
  if (bytes.byteLength === 0) return { ok: false, message: "O arquivo está vazio." };
  if (bytes.byteLength > MAX_UPLOAD_BYTES) return { ok: false, message: "A imagem precisa ter no máximo 5 MB." };

  let image: ImageInspection | null = null;
  if (matches(bytes, PNG_SIGNATURE) && bytes.length >= 24) {
    image = { mimeType: "image/png", width: readUint32(bytes, 16), height: readUint32(bytes, 20), sizeBytes: bytes.byteLength };
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const dimensions = jpegDimensions(bytes);
    if (dimensions) image = { mimeType: "image/jpeg", ...dimensions, sizeBytes: bytes.byteLength };
  } else if (String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") {
    const dimensions = webpDimensions(bytes);
    if (dimensions) image = { mimeType: "image/webp", ...dimensions, sizeBytes: bytes.byteLength };
  } else {
    const raw = new TextDecoder().decode(bytes);
    const sanitized = sanitizeSvg(raw);
    if (sanitized.ok) {
      image = { mimeType: "image/svg+xml", ...svgDimensions(sanitized.svg), sizeBytes: bytes.byteLength, sanitizedSvg: sanitized.svg };
    }
  }

  if (!image) return { ok: false, message: "Não foi possível identificar uma imagem válida." };
  if (declaredType && declaredType !== image.mimeType) return { ok: false, message: "O tipo declarado não corresponde ao conteúdo do arquivo." };
  const declaredExtension = extensionMime(fileName);
  if (declaredExtension && declaredExtension !== image.mimeType) return { ok: false, message: "A extensão não corresponde ao conteúdo do arquivo." };
  if (image.width < 1 || image.height < 1 || image.width > 8192 || image.height > 8192) return { ok: false, message: "A imagem precisa ter dimensões entre 1 e 8192 pixels." };
  return { ok: true, image };
}

