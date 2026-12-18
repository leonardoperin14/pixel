import { getCloudflareContext } from "@opennextjs/cloudflare";

import { validateCaktoOffer } from "@/lib/domain/payment-outcome";

type CaktoCredentials = {
  clientId: string;
  clientSecret: string;
  productId: string;
};

type CaktoOffer = {
  id?: string;
  name?: string;
  product?: string;
  price?: number | string;
  units?: number;
  status?: string;
  type?: string;
  detail?: string;
};

export type VerifiedCaktoOrder = {
  id: string;
  status: string;
  paymentMethod: string;
  baseAmount: number | string;
  productId: string | undefined;
};

export type CaktoPaidOrderLookup = {
  order: VerifiedCaktoOrder;
  expectedProductId: string;
};

function offerName(reservationId: string): string {
  return `Mural · compra ${reservationId}`;
}

function validatedOffer(
  received: CaktoOffer,
  expectedName: string,
  expectedProductId: string,
  expectedAmountCents: number,
): { offerId: string; checkoutUrl: string; productId: string } | null {
  if (!received.id || !validateCaktoOffer({
    expectedName,
    expectedProductId,
    expectedAmountCents,
    received,
  })) return null;
  return {
    offerId: received.id,
    checkoutUrl: `https://pay.cakto.com.br/${received.id}`,
    productId: expectedProductId,
  };
}

async function findExistingOffer(input: {
  token: string;
  name: string;
  productId: string;
  amountCents: number;
}): Promise<{ offerId: string; checkoutUrl: string; productId: string } | null> {
  const query = new URLSearchParams({
    name: input.name,
    product: input.productId,
    status: "active",
    type: "unique",
    ordering: "-createdAt",
    limit: "10",
  });
  const response = await fetch(`https://api.cakto.com.br/public_api/offers/?${query}`, {
    headers: { Authorization: `Bearer ${input.token}` },
  });
  if (!response.ok) throw new Error(`Falha ao consultar ofertas Cakto (${response.status}).`);
  const payload = await response.json() as { results?: CaktoOffer[] };
  for (const offer of payload.results ?? []) {
    const validated = validatedOffer(offer, input.name, input.productId, input.amountCents);
    if (validated) return validated;
  }
  return null;
}

async function credentials(): Promise<CaktoCredentials> {
  let cloudflareEnv: Partial<CloudflareEnv> = {};
  try {
    cloudflareEnv = (await getCloudflareContext({ async: true })).env;
  } catch {
    // Plain `next dev` loads server-only credentials from .env.local.
  }
  const clientId = cloudflareEnv.CAKTO_CLIENT_ID || process.env.CAKTO_CLIENT_ID;
  const clientSecret = cloudflareEnv.CAKTO_CLIENT_SECRET || process.env.CAKTO_CLIENT_SECRET;
  const productId = cloudflareEnv.CAKTO_PRODUCT_ID || process.env.CAKTO_PRODUCT_ID;
  if (!clientId || !clientSecret || !productId) {
    throw new Error("Cakto não configurada.");
  }
  return { clientId, clientSecret, productId };
}

async function accessToken(clientId: string, clientSecret: string): Promise<string> {
  const response = await fetch("https://api.cakto.com.br/public_api/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret }),
  });
  const payload = await response.json() as { access_token?: string; error?: string };
  if (!response.ok || !payload.access_token) throw new Error(`Falha na autenticação Cakto (${response.status}).`);
  return payload.access_token;
}

export async function createCaktoOffer(input: {
  reservationId: string;
  amountCents: number;
}): Promise<{ offerId: string; checkoutUrl: string; productId: string }> {
  const config = await credentials();
  const token = await accessToken(config.clientId, config.clientSecret);
  const name = offerName(input.reservationId);
  const existing = await findExistingOffer({
    token,
    name,
    productId: config.productId,
    amountCents: input.amountCents,
  });
  if (existing) return existing;
  const response = await fetch("https://api.cakto.com.br/public_api/offers/", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name,
      price: input.amountCents / 100,
      product: config.productId,
      units: 1,
      status: "active",
      type: "unique",
      intervalType: "lifetime",
      interval: 1,
    }),
  });
  const payload = await response.json() as CaktoOffer;
  if (!response.ok || !payload.id) throw new Error(`Falha ao criar oferta Cakto (${response.status}).`);
  const validated = validatedOffer(payload, name, config.productId, input.amountCents);
  if (!validated) {
    throw new Error("A Cakto devolveu uma oferta diferente da compra calculada.");
  }
  return validated;
}

export async function requestCaktoRefund(orderId: string): Promise<boolean> {
  const config = await credentials();
  const token = await accessToken(config.clientId, config.clientSecret);
  const response = await fetch(`https://api.cakto.com.br/public_api/orders/${encodeURIComponent(orderId)}/refund/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.ok || response.status === 409;
}

export async function loadCaktoOrder(orderId: string): Promise<VerifiedCaktoOrder> {
  const config = await credentials();
  const token = await accessToken(config.clientId, config.clientSecret);
  const response = await fetch(`https://api.cakto.com.br/public_api/orders/${encodeURIComponent(orderId)}/`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = await response.json() as {
    id?: string;
    status?: string;
    paymentMethod?: string;
    baseAmount?: number | string;
    product?: { id?: string; short_id?: string };
  };
  if (!response.ok || !payload.id || !payload.status || !payload.paymentMethod || payload.baseAmount === undefined) {
    throw new Error(`Falha ao confirmar pedido Cakto (${response.status}).`);
  }
  return {
    id: payload.id,
    status: payload.status,
    paymentMethod: payload.paymentMethod,
    baseAmount: payload.baseAmount,
    productId: payload.product?.id ?? payload.product?.short_id,
  };
}

export async function findPaidCaktoOrderByOffer(offerId: string): Promise<CaktoPaidOrderLookup | null> {
  const config = await credentials();
  const token = await accessToken(config.clientId, config.clientSecret);
  const query = new URLSearchParams({ offer: offerId, status: "paid", limit: "10" });
  const response = await fetch(`https://api.cakto.com.br/public_api/orders/?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = await response.json() as { results?: Array<{
    id?: string;
    status?: string;
    paymentMethod?: string;
    baseAmount?: number | string;
    product?: { id?: string; short_id?: string };
  }> };
  if (!response.ok) throw new Error(`Falha ao reconciliar pedidos Cakto (${response.status}).`);
  const paid = (payload.results ?? []).find((order) => (
    order.id && order.status === "paid" && order.paymentMethod && order.baseAmount !== undefined
  ));
  if (!paid?.id || !paid.status || !paid.paymentMethod || paid.baseAmount === undefined) return null;
  return {
    expectedProductId: config.productId,
    order: {
      id: paid.id,
      status: paid.status,
      paymentMethod: paid.paymentMethod,
      baseAmount: paid.baseAmount,
      productId: paid.product?.id ?? paid.product?.short_id,
    },
  };
}
