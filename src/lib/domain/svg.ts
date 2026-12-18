const DANGEROUS_TAGS = [
  "script",
  "foreignObject",
  "iframe",
  "object",
  "embed",
  "link",
  "meta",
  "style",
  "animate",
  "animateTransform",
  "set",
  "handler",
  "listener",
];

const EVENT_ATTR = /\son[a-z]+\s*=/i;
const URL_ATTRIBUTE = /\b(?:href|xlink:href|src)\s*=\s*(['"])(.*?)\1/gi;
const CSS_URL = /url\s*\(\s*(['"]?)(.*?)\1\s*\)/gi;
const EXTERNAL_RESOURCE = /(?:@import|<!ENTITY|<!DOCTYPE)/i;

function hasUnsafeReferences(raw: string): boolean {
  for (const pattern of [URL_ATTRIBUTE, CSS_URL]) {
    pattern.lastIndex = 0;
    for (let match = pattern.exec(raw); match; match = pattern.exec(raw)) {
      const value = match[2].trim();
      if (!/^#[A-Za-z_][\w:.-]*$/.test(value)) return true;
    }
  }
  return false;
}

export function isSvgMarkup(content: string): boolean {
  const trimmed = content.trim();
  return (
    trimmed.startsWith("<svg") ||
    (trimmed.startsWith("<?xml") && trimmed.includes("<svg"))
  );
}

export function sanitizeSvg(raw: string): { ok: true; svg: string } | { ok: false; message: string } {
  if (!isSvgMarkup(raw)) {
    return { ok: false, message: "Arquivo SVG inválido." };
  }

  if (raw.length > 1_000_000) {
    return { ok: false, message: "SVG grande demais." };
  }

  for (const tag of DANGEROUS_TAGS) {
    if (new RegExp(`<${tag}\\b`, "i").test(raw)) {
      return { ok: false, message: "SVG rejeitado: conteúdo ativo não é permitido." };
    }
  }
  if (EVENT_ATTR.test(raw) || EXTERNAL_RESOURCE.test(raw) || hasUnsafeReferences(raw)) {
    return { ok: false, message: "SVG rejeitado: eventos e recursos externos não são permitidos." };
  }

  return { ok: true, svg: raw };
}
