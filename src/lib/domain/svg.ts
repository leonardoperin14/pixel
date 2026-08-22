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
const ACTIVE_URL = /(?:href|xlink:href|src)\s*=\s*(['"])\s*(?:javascript:|data:|https?:|file:|blob:)/i;
const EXTERNAL_RESOURCE = /(?:@import|url\s*\(\s*(?:https?:|data:|file:|blob:)|<!ENTITY|<!DOCTYPE)/i;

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
  if (EVENT_ATTR.test(raw) || ACTIVE_URL.test(raw) || EXTERNAL_RESOURCE.test(raw)) {
    return { ok: false, message: "SVG rejeitado: eventos e recursos externos não são permitidos." };
  }

  return { ok: true, svg: raw };
}
