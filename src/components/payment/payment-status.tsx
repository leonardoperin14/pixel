"use client";

import { ArrowLeft, ArrowUpRight, CheckCircle2, Clock3, RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import PurchaseProgress from "@/components/payment/purchase-progress";

type ReservationStatus = {
  id: string;
  title: string;
  slug: string;
  status: string;
  advertisementStatus: string;
  paymentStatus: string | null;
  checkoutUrl: string | null;
  expiresAt: string;
  failureCode: string | null;
};

function isPublished(reservation: ReservationStatus): boolean {
  return reservation.status === "CONVERTED"
    && (reservation.advertisementStatus === "PUBLISHED" || reservation.advertisementStatus === "PAID");
}

function isFinishedWithoutPublication(reservation: ReservationStatus): boolean {
  return ["EXPIRED", "CANCELLED"].includes(reservation.status)
    || ["REJECTED", "EXPIRED", "REFUNDED", "CHARGEBACK"].includes(reservation.paymentStatus ?? "")
    || (reservation.paymentStatus === "REVIEW_REQUIRED" && reservation.failureCode !== "OFFER_CREATE_FAILED");
}

export default function PaymentStatus({ reservationId }: { reservationId: string }) {
  const router = useRouter();
  const [reservation, setReservation] = useState<ReservationStatus | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const loadStatus = useCallback(async () => {
    const response = await fetch(`/api/reservations/${reservationId}`, { cache: "no-store" });
    const data = (await response.json()) as { reservation?: ReservationStatus; error?: string };
    if (response.status === 401) {
      router.push(`/login?returnTo=${encodeURIComponent(`/pagamento/${reservationId}`)}`);
      return;
    }
    if (!response.ok || !data.reservation) throw new Error(data.error ?? "Não foi possível consultar o pagamento.");
    setReservation(data.reservation);
    setError("");
    setLoading(false);
    setUpdatedAt(new Date());
  }, [reservationId, router]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        await loadStatus();
      } catch (requestError: unknown) {
        if (active) {
          setError(requestError instanceof Error ? requestError.message : "Falha ao consultar o pagamento.");
          setLoading(false);
        }
      }
    };
    void refresh();
    const timer = window.setInterval(() => {
      if (active) void refresh();
    }, 4_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadStatus]);

  async function prepareCheckout() {
    setError("");
    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reservationId }),
    });
    const data = (await response.json()) as { checkoutUrl?: string; error?: string };
    if (!response.ok || !data.checkoutUrl) {
      setError(data.error ?? "Não foi possível abrir o Pix.");
      return;
    }
    window.open(data.checkoutUrl, "_blank", "noopener,noreferrer");
    await loadStatus();
  }

  async function refreshNow() {
    setRefreshing(true);
    try {
      await loadStatus();
    } catch (requestError: unknown) {
      setError(requestError instanceof Error ? requestError.message : "Falha ao consultar o pagamento.");
    } finally {
      setRefreshing(false);
    }
  }

  if (loading) {
    return <div className="payment-state"><RefreshCw className="spin" size={24} /><h1>Consultando sua compra...</h1></div>;
  }

  if (error && !reservation) {
    return <div className="payment-state"><TriangleAlert size={28} /><h1>Não foi possível consultar.</h1><p>{error}</p><button className="primary-button" onClick={() => { setLoading(true); void loadStatus(); }}>Tentar novamente</button></div>;
  }

  if (!reservation) return null;
  const published = isPublished(reservation);
  const finished = isFinishedWithoutPublication(reservation);

  return (
    <div className="payment-state">
      <PurchaseProgress stage={published ? "confirmed" : "payment"} />
      {published ? <CheckCircle2 className="payment-success-icon" size={36} /> : finished ? <TriangleAlert className="payment-error-icon" size={34} /> : <Clock3 className="payment-pending-icon" size={34} />}
      <span className="eyebrow">{published ? "Pagamento confirmado" : finished ? "Compra não concluída" : "Aguardando Pix"}</span>
      <h1>{published ? "Seu anúncio está no ar." : finished ? "Esse pagamento não publicou o anúncio." : "Finalize o Pix em outra aba."}</h1>
      <p>{published
        ? `${reservation.title} já aparece no mural.`
        : finished
          ? "Você pode voltar ao mural e escolher uma nova área. Se houve cobrança, o caso ficará sinalizado para reembolso."
          : "Esta página atualiza automaticamente a cada quatro segundos. Deixe-a aberta enquanto paga."}</p>
      {error && <div className="selection-alert error">{error}</div>}
      <div className="payment-actions">
        {published && <Link className="primary-button" href={`/a/${reservation.slug}`}>Ver anúncio <ArrowUpRight size={16} /></Link>}
        {!published && !finished && reservation.checkoutUrl && <a className="primary-button" href={reservation.checkoutUrl} target="_blank" rel="noreferrer">Abrir checkout Pix <ArrowUpRight size={16} /></a>}
        {!published && !finished && !reservation.checkoutUrl && <button className="primary-button" onClick={() => { void prepareCheckout(); }}>Preparar checkout Pix</button>}
        <Link className="text-arrow" href={published ? "/dashboard" : "/"}><ArrowLeft size={15} /> {published ? "Ir para o dashboard" : "Voltar ao mural"}</Link>
      </div>
      {!published && !finished && (
        <button className="payment-refresh" disabled={refreshing} onClick={() => { void refreshNow(); }}>
          <RefreshCw className={refreshing ? "spin" : ""} size={13} />
          {refreshing ? "Atualizando..." : "Atualizar agora"}
          {updatedAt && <span>· {updatedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
        </button>
      )}
      {!published && !finished && <small>O primeiro Pix aprovado ocupa a área. Se ela já tiver sido vendida, o reembolso é solicitado automaticamente.</small>}
    </div>
  );
}
