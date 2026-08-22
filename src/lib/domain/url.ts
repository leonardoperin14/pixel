const BLOCKED_PROTOCOLS = new Set([
  "javascript:",
  "data:",
  "vbscript:",
  "file:",
  "blob:",
]);

export function normalizeDestinationUrl(raw: string): string {
  return raw.trim();
}

export function validateDestinationUrl(raw: string): { ok: true; url: string } | { ok: false; message: string } {
  const value = normalizeDestinationUrl(raw);
  if (!value) {
    return { ok: false, message: "Informe a URL de destino." };
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { ok: false, message: "URL inválida. Use um endereço completo, como https://suaempresa.com." };
  }

  const protocol = parsed.protocol.toLowerCase();
  if (BLOCKED_PROTOCOLS.has(protocol)) {
    return { ok: false, message: "Essa URL não é permitida." };
  }

  if (protocol !== "https:") {
    return { ok: false, message: "A URL de destino precisa usar HTTPS." };
  }

  if (!parsed.hostname || parsed.hostname === "localhost") {
    return { ok: false, message: "Informe um domínio público válido." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, message: "A URL não pode conter credenciais." };
  }

  return { ok: true, url: parsed.toString() };
}

export function isSafeRedirectTarget(url: string): boolean {
  const result = validateDestinationUrl(url);
  return result.ok;
}
