"use client";

import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Eye,
  Link2,
  Minus,
  Move,
  MousePointer2,
  MousePointerClick,
  Plus,
  RotateCcw,
  Sparkles,
  ZoomIn,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  CELL_SIZE,
  GRID_HEIGHT,
  GRID_WIDTH,
  TOTAL_CELLS,
} from "@/lib/config/mural";
import {
  clampRectToGrid,
  normalizeSquareSelection,
  type CellRect,
  validateCellRect,
} from "@/lib/domain/geometry";
import { formatBRL } from "@/lib/domain/money";
import {
  calculateAdvertisementPrice,
  DEFAULT_PRICING_TIERS,
  DEFAULT_SIZE_DISCOUNTS,
  type PriceQuote,
} from "@/lib/domain/pricing";
import {
  type DemoAdvertisement,
} from "@/lib/domain/mural-demo";
import { hasOverlap } from "@/lib/domain/overlap";
import AdvertisementEditor, { type AdvertisementDraft, type AdvertisementPreview } from "@/components/advertisement/advertisement-editor";
import AccountActions from "@/components/auth/account-actions";
import PurchaseProgress from "@/components/payment/purchase-progress";

type ViewState = { x: number; y: number; zoom: number };
type ActiveReservation = {
  id: string;
  advertisementId: string;
  area: CellRect;
  expiresAt: string;
};

type PersistentPublicAdvertisement = {
  id: string;
  slug: string;
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  description: string;
  destinationUrl: string;
  clickCount: number;
  impressionCount: number;
};

type DisplayAdvertisement = DemoAdvertisement & {
  externalDestinationUrl: string;
  clickCount: number;
  impressionCount: number;
};

type AdvertisementTooltip = {
  advertisement: DisplayAdvertisement;
  left: number;
  top: number;
};

type PricingCheckpoint = {
  occupancyStart: number;
  pricePerPixelCents: number;
};

type MuralStats = {
  occupancy: number;
  remainingPixels: number;
  amountRaisedCents: number;
  visitorCount: number;
  pricingCheckpoints: PricingCheckpoint[];
};

const NAVIGATION_PADDING_CELLS = 24;
const RENDER_MARGIN_CELLS = 100;
const INITIAL_ZOOM = 0.75;
const INITIAL_VIEW: ViewState = {
  x: (GRID_WIDTH - GRID_WIDTH / INITIAL_ZOOM) / 2,
  y: (GRID_HEIGHT - GRID_HEIGHT / INITIAL_ZOOM) / 2,
  zoom: INITIAL_ZOOM,
};
const MIN_ZOOM = 0.55;
const MAX_ZOOM = 4;
function makeInitialQuote(occupiedCells = 0): PriceQuote {
  return calculateAdvertisementPrice({
      area: { x: 0, y: 0, width: 1, height: 1 },
    occupiedCells,
    totalCells: TOTAL_CELLS,
    pricingTiers: DEFAULT_PRICING_TIERS,
    sizeDiscountTiers: DEFAULT_SIZE_DISCOUNTS,
  });
}

function clampView(view: ViewState): ViewState {
  const size = GRID_WIDTH / view.zoom;
  const minX = -NAVIGATION_PADDING_CELLS;
  const maxX = GRID_WIDTH + NAVIGATION_PADDING_CELLS - size;
  const minY = -NAVIGATION_PADDING_CELLS;
  const maxY = GRID_HEIGHT + NAVIGATION_PADDING_CELLS - size;
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return {
    ...view,
    x: minX > maxX ? centerX : Math.max(minX, Math.min(maxX, view.x)),
    y: minY > maxY ? centerY : Math.max(minY, Math.min(maxY, view.y)),
  };
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value * 100);
}

function formatInteger(value: number): string {
  return new Intl.NumberFormat("pt-BR").format(value);
}

function getSelectionLabel(rect: CellRect): string {
  return `${rect.width * CELL_SIZE} × ${rect.height * CELL_SIZE}`;
}

function persistentAdToDisplay(ad: PersistentPublicAdvertisement): DisplayAdvertisement {
  const initials = ad.title.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "AD";
  return {
    id: ad.id,
    slug: ad.slug,
    name: ad.title,
    category: "Anúncio",
    description: ad.description,
    externalDestinationUrl: ad.destinationUrl,
    clickCount: ad.clickCount,
    impressionCount: ad.impressionCount,
    initials,
    fill: "#e9e6ff",
    accent: "#6158c4",
    destinationUrl: `/go/${ad.id}`,
    x: ad.x,
    y: ad.y,
    width: ad.width,
    height: ad.height,
  };
}

export default function MuralExperience() {
  const router = useRouter();
  const svgRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<{
    kind: "pan" | "select";
    clientX: number;
    clientY: number;
    view: ViewState;
    startCell?: { x: number; y: number };
  } | null>(null);
  const selectionRef = useRef<CellRect | null>(null);
  const quoteRequestRef = useRef<AbortController | null>(null);

  const [mode, setMode] = useState<"browse" | "select">("browse");
  const [view, setView] = useState<ViewState>(INITIAL_VIEW);
  const [selection, setSelection] = useState<CellRect | null>(null);
  const [quote, setQuote] = useState<PriceQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [selectionMessage, setSelectionMessage] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [activeReservation, setActiveReservation] = useState<ActiveReservation | null>(null);
  const [publishedAdvertisements, setPublishedAdvertisements] = useState<DisplayAdvertisement[]>([]);
  const [muralStats, setMuralStats] = useState<MuralStats | null>(null);
  const [editorPreview, setEditorPreview] = useState<AdvertisementPreview | null>(null);
  const [advertisementTooltip, setAdvertisementTooltip] = useState<AdvertisementTooltip | null>(null);

  const occupiedAdvertisements: CellRect[] = publishedAdvertisements;
  const occupiedCells = publishedAdvertisements.reduce((total, ad) => total + ad.width * ad.height, 0);
  const occupancy = occupiedCells / TOTAL_CELLS;
  const selectionError = selection ? validateCellRect(selection) : null;
  const selectionOccupied = selection ? hasOverlap(selection, occupiedAdvertisements) : false;
  const selectionIsValid = Boolean(selection && !selectionError && !selectionOccupied);
  const activeQuote = quote ?? makeInitialQuote(occupiedCells);
  // Keep the progress indicator tied to the exact areas rendered on this
  // canvas. The API can arrive at a different moment while persistent ads
  // are being swapped into the board, which used to make the marker jump.
  const progressOccupancy = occupancy;
  const amountRaisedCents = muralStats?.amountRaisedCents ?? 0;
  const remainingPixels = muralStats?.remainingPixels ?? Math.max(0, TOTAL_CELLS * CELL_SIZE * CELL_SIZE - occupiedCells * CELL_SIZE * CELL_SIZE);
  const pricingCheckpoints = muralStats?.pricingCheckpoints ?? DEFAULT_PRICING_TIERS.map((tier) => ({
    occupancyStart: tier.minOccupancy,
    pricePerPixelCents: tier.pricePerPixelCents,
  }));
  const currentPriceCheckpoint = [...pricingCheckpoints].reverse().find((checkpoint) => checkpoint.occupancyStart <= progressOccupancy);

  const viewBox = useMemo(() => {
    // The SVG is drawn in pixels while the interaction state is stored in
    // cells. Keep the two coordinate systems explicit so the board fills the
    // viewport and pointer movement maps to the visible grid.
    const size = GRID_WIDTH * CELL_SIZE / view.zoom;
    return `${view.x * CELL_SIZE} ${view.y * CELL_SIZE} ${size} ${size}`;
  }, [view]);

  useEffect(() => {
    return () => quoteRequestRef.current?.abort();
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/mural")
      .then(async (response) => {
        if (!response.ok) throw new Error("mural_load_failed");
        return (await response.json()) as {
          source: "unavailable" | "d1";
          stats?: MuralStats;
          advertisements: PersistentPublicAdvertisement[];
        };
      })
      .then((data) => {
        if (!active) return;
        if (data.stats) setMuralStats(data.stats);
        const advertisements = data.advertisements.map(persistentAdToDisplay);
        setPublishedAdvertisements(advertisements);
        void fetch("/api/analytics/visit", { method: "POST" })
          .then(async (response) => response.ok ? response.json() as Promise<{ visitorCount: number }> : null)
          .then((audience) => {
            if (!active || !audience) return;
            setMuralStats((current) => current ? { ...current, visitorCount: audience.visitorCount } : current);
          })
          .then(async () => {
            for (let index = 0; index < advertisements.length; index += 25) {
              await fetch("/api/analytics/impressions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ advertisementIds: advertisements.slice(index, index + 25).map((ad) => ad.id) }),
              });
            }
          })
          .catch(() => undefined);
      })
      .catch(() => {
        setSelectionMessage("Não foi possível atualizar o mural agora.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/reservations", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() as Promise<{ reservation: {
        id: string; advertisementId: string; x: number; y: number; width: number; height: number; expiresAt: string;
      } | null }> : { reservation: null })
      .then(({ reservation }) => {
        if (!active || !reservation) return;
        setActiveReservation({
          id: reservation.id,
          advertisementId: reservation.advertisementId,
          area: { x: reservation.x, y: reservation.y, width: reservation.width, height: reservation.height },
          expiresAt: reservation.expiresAt,
        });
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  function getBoardMetrics() {
    const svg = svgRef.current;
    if (!svg) return null;
    const bounds = svg.getBoundingClientRect();
    const size = GRID_WIDTH / view.zoom;
    const scale = Math.min(bounds.width / size, bounds.height / size);
    const width = size * scale;
    const height = size * scale;
    return {
      size,
      width,
      height,
      left: bounds.left + (bounds.width - width) / 2,
      top: bounds.top + (bounds.height - height) / 2,
    };
  }

  function tooltipPosition(clientX: number, clientY: number) {
    const viewport = viewportRef.current;
    if (!viewport) return null;
    const bounds = viewport.getBoundingClientRect();
    const horizontalPadding = Math.min(132, bounds.width / 2);
    return {
      left: Math.max(horizontalPadding, Math.min(bounds.width - horizontalPadding, clientX - bounds.left)),
      top: Math.max(104, Math.min(bounds.height - 18, clientY - bounds.top - 12)),
    };
  }

  function showAdvertisementTooltip(advertisement: DisplayAdvertisement, clientX: number, clientY: number) {
    const position = tooltipPosition(clientX, clientY);
    if (position) setAdvertisementTooltip({ advertisement, ...position });
  }

  function showFocusedAdvertisementTooltip(advertisement: DisplayAdvertisement, element: Element) {
    const bounds = element.getBoundingClientRect();
    showAdvertisementTooltip(advertisement, bounds.left + bounds.width / 2, bounds.top);
  }

  function pointToCell(clientX: number, clientY: number): { x: number; y: number } | null {
    const metrics = getBoardMetrics();
    if (!metrics) return null;
    if (clientX < metrics.left || clientX > metrics.left + metrics.width || clientY < metrics.top || clientY > metrics.top + metrics.height) return null;
    const logicalX = view.x + ((clientX - metrics.left) / metrics.width) * metrics.size;
    const logicalY = view.y + ((clientY - metrics.top) / metrics.height) * metrics.size;
    if (logicalX < 0 || logicalY < 0 || logicalX >= GRID_WIDTH || logicalY >= GRID_HEIGHT) return null;
    return {
      x: Math.floor(logicalX),
      y: Math.floor(logicalY),
    };
  }

  function requestQuote(rect: CellRect) {
    quoteRequestRef.current?.abort();
    const controller = new AbortController();
    quoteRequestRef.current = controller;
    setQuote(null);
    setQuoteLoading(true);
    setSelectionMessage("");

    void fetch("/api/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rect),
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = (await response.json()) as { quote?: PriceQuote; error?: string };
        if (!response.ok || !data.quote) {
          throw new Error(data.error ?? "Não foi possível cotar essa área.");
        }
        setQuote(data.quote);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setSelectionMessage(error instanceof Error ? error.message : "Falha ao calcular o preço.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setQuoteLoading(false);
      });
  }

  function selectToCell(endCell: { x: number; y: number }) {
    const interaction = interactionRef.current;
    if (!interaction?.startCell) return;
    const next = clampRectToGrid(
      normalizeSquareSelection(interaction.startCell.x, interaction.startCell.y, endCell.x, endCell.y),
    );
    selectionRef.current = next;
    setSelection(next);
    setQuote(null);
    setSelectionMessage("");
    setEditorOpen(false);
    setEditorPreview(null);
  }

  function handlePointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if ((event.target as Element).closest("a")) return;
    const cell = pointToCell(event.clientX, event.clientY);
    if (mode === "select" && !cell) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    interactionRef.current = {
      kind: mode === "select" ? "select" : "pan",
      clientX: event.clientX,
      clientY: event.clientY,
      view,
      ...(mode === "select" && cell ? { startCell: cell } : {}),
    };
    if (mode === "select" && cell) {
      const next = { x: cell.x, y: cell.y, width: 1, height: 1 };
      selectionRef.current = next;
      setSelection(next);
      setSelectionMessage("");
      setQuote(null);
      setEditorOpen(false);
      setEditorPreview(null);
    }
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const interaction = interactionRef.current;
    if (!interaction) return;
    if (interaction.kind === "select") {
      const cell = pointToCell(event.clientX, event.clientY);
      if (cell) selectToCell(cell);
      return;
    }

    const metrics = getBoardMetrics();
    if (!metrics) return;
    const next = clampView({
      ...interaction.view,
      x: interaction.view.x - ((event.clientX - interaction.clientX) / metrics.width) * metrics.size,
      y: interaction.view.y - ((event.clientY - interaction.clientY) / metrics.height) * metrics.size,
    });
    setView(next);
  }

  function handlePointerUp(event: React.PointerEvent<SVGSVGElement>) {
    const interaction = interactionRef.current;
    interactionRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const latestSelection = selectionRef.current;
    if (interaction?.kind === "select" && latestSelection) {
      const error = validateCellRect(latestSelection);
      if (error) setSelectionMessage(error.message);
      else if (hasOverlap(latestSelection, occupiedAdvertisements)) setSelectionMessage("Essa seleção passa por um anúncio publicado.");
      else requestQuote(latestSelection);
    }
  }

  function handleWheel(event: React.WheelEvent<SVGSVGElement>) {
    event.preventDefault();
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.zoom * (event.deltaY < 0 ? 1.15 : 0.87)));
    if (nextZoom === view.zoom) return;
    const metrics = getBoardMetrics();
    const currentSize = GRID_WIDTH / view.zoom;
    const focus = metrics
      ? {
          x: view.x + ((event.clientX - metrics.left) / metrics.width) * currentSize,
          y: view.y + ((event.clientY - metrics.top) / metrics.height) * currentSize,
        }
      : undefined;
    zoomTo(nextZoom, focus);
  }

  function zoomTo(nextZoom: number, focus?: { x: number; y: number }) {
    const targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    setView((current) => {
      const currentSize = GRID_WIDTH / current.zoom;
      const nextSize = GRID_WIDTH / targetZoom;
      const focusX = focus?.x ?? current.x + currentSize / 2;
      const focusY = focus?.y ?? current.y + currentSize / 2;
      const focusRatioX = (focusX - current.x) / currentSize;
      const focusRatioY = (focusY - current.y) / currentSize;
      return clampView({
        zoom: targetZoom,
        x: focusX - focusRatioX * nextSize,
        y: focusY - focusRatioY * nextSize,
      });
    });
  }

  function resetView() {
    setView(INITIAL_VIEW);
  }

  /*
      throw new Error("NÃ£o foi possÃ­vel guardar a imagem neste navegador. Tente uma imagem menor.");
    }
  */
  async function handleReservation(draft: AdvertisementDraft, file: File) {
    const authResponse = await fetch("/api/auth/me", { cache: "no-store" });
    const authData = (await authResponse.json()) as { user?: unknown };
    if (!authData.user) {
      const buyState = [draft.x, draft.y, draft.width, draft.height].join(",");
      router.push(`/login?returnTo=${encodeURIComponent(`/?buy=${buyState}`)}`);
      return;
    }
    const uploadData = new FormData();
    uploadData.append("file", file);
    const uploadResponse = await fetch("/api/upload", { method: "POST", body: uploadData });
    const uploaded = (await uploadResponse.json()) as { assetId?: string; image?: { key: string; mimeType: string; width: number; height: number }; error?: string };
    if (!uploadResponse.ok || !uploaded.image) {
      if (uploadResponse.status === 401) throw new Error("Entre na sua conta para comprar um espaço.");
      throw new Error(uploaded.error ?? "Não foi possível enviar a imagem.");
    }

    const reservationResponse = await fetch("/api/reservations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        x: draft.x,
        y: draft.y,
        width: draft.width,
        height: draft.height,
        title: draft.title,
        description: draft.description,
        destinationUrl: draft.destinationUrl,
        assetId: uploaded.assetId,
        imageKey: uploaded.image.key,
        imageType: uploaded.image.mimeType,
        imageWidth: uploaded.image.width,
        imageHeight: uploaded.image.height,
        displayMode: draft.displayMode,
      }),
    });
    const reservationData = (await reservationResponse.json()) as { reservation?: { id: string; advertisementId: string; expiresAt: string }; error?: string };
    if (!reservationResponse.ok || !reservationData.reservation) {
      throw new Error(reservationData.error ?? "Não foi possível preparar a compra dessa área.");
    }

    const reservation = {
      id: reservationData.reservation.id,
      advertisementId: reservationData.reservation.advertisementId,
      area: { x: draft.x, y: draft.y, width: draft.width, height: draft.height },
      expiresAt: reservationData.reservation.expiresAt,
    };
    setActiveReservation(reservation);
    const checkoutResponse = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reservationId: reservation.id }),
    });
    const checkout = (await checkoutResponse.json()) as { checkoutUrl?: string; error?: string };
    if (!checkoutResponse.ok || !checkout.checkoutUrl) {
      throw new Error(checkout.error ?? "A compra foi preparada, mas não foi possível abrir o pagamento.");
    }
    router.push(`/pagamento/${reservation.id}`);
  }

  async function cancelActiveReservation() {
    if (!activeReservation) return;
    const response = await fetch(`/api/reservations/${activeReservation.id}`, { method: "DELETE" });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setSelectionMessage(data.error ?? "Não foi possível cancelar a reserva.");
      return;
    }
    setActiveReservation(null);
    setSelectionMessage("");
    setMode("select");
  }

  async function continueCheckout() {
    if (!activeReservation) return;
    setSelectionMessage("");
    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reservationId: activeReservation.id }),
    });
    const data = (await response.json()) as { checkoutUrl?: string; error?: string };
    if (!response.ok || !data.checkoutUrl) {
      setSelectionMessage(data.error ?? "Não foi possível abrir o pagamento.");
      return;
    }
    router.push(`/pagamento/${activeReservation.id}`);
  }

  function changeMode(nextMode: "browse" | "select") {
    setMode(nextMode);
    setEditorOpen(false);
    setEditorPreview(null);
    if (nextMode === "browse") {
      selectionRef.current = null;
      setSelection(null);
      setQuote(null);
      setSelectionMessage("");
    }
  }

  const handleEditorPreviewChange = useCallback((preview: AdvertisementPreview | null) => {
    setEditorPreview(preview);
  }, []);

  function handleEditorBack() {
    setEditorPreview(null);
    setEditorOpen(false);
  }

  async function beginEditor() {
    if (!selection) return;
    const response = await fetch("/api/auth/me", { cache: "no-store" });
    const data = (await response.json()) as { user?: unknown };
    if (!data.user) {
      const buyState = [selection.x, selection.y, selection.width, selection.height].join(",");
      router.push(`/login?returnTo=${encodeURIComponent(`/?buy=${buyState}`)}`);
      return;
    }
    setEditorOpen(true);
  }

  useEffect(() => {
    const encoded = new URLSearchParams(window.location.search).get("buy");
    if (!encoded) return;
    const [x, y, width, height] = encoded.split(",").map(Number);
    const restored = { x, y, width, height };
    if (validateCellRect(restored)) return;
    queueMicrotask(() => {
      selectionRef.current = restored;
      setSelection(restored);
      setMode("select");
      setEditorOpen(true);
      requestQuote(restored);
      window.history.replaceState(null, "", "/");
    });
  }, []);

  return (
    <section id="mural" className="mural-section">
      <div className="section-heading mural-heading">
        <div>
          <span className="eyebrow"><Sparkles size={13} /> O mural vivo</span>
          <h2>Encontre um espaço.<br /><em>Deixe sua marca.</em></h2>
        </div>
        <p className="section-intro">Cada bloco abaixo é um projeto real construindo algo na internet. Encontre um espaço vazio e deixe sua marca.</p>
      </div>

      <div className="mural-layout">
        <div className="mural-card">
          <div className="canvas-floating-brand">
            <Link className="brand" href="/" aria-label="1milhaodepixels">
              <span>1milhaodepixels</span>
            </Link>
          </div>
          <div className="canvas-progress-hud" aria-label="Progresso do mural">
            <div className="canvas-progress-summary">
              <span><strong>{formatPercent(progressOccupancy)}%</strong> preenchido</span>
              <span><strong>{formatInteger(remainingPixels)}</strong> pixels livres</span>
              <span><strong>{formatBRL(amountRaisedCents)}</strong> arrecadados</span>
              <span><strong>{formatInteger(muralStats?.visitorCount ?? 0)}</strong> visitantes</span>
            </div>
            <div
              className="canvas-progress-track"
              role="progressbar"
              aria-label="Ocupação do mural"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Number((progressOccupancy * 100).toFixed(2))}
            >
              <span
                className="canvas-progress-fill"
                style={{ width: `${Math.min(100, Math.max(0, progressOccupancy * 100))}%` }}
              />
              {pricingCheckpoints.filter((checkpoint) => checkpoint.occupancyStart > 0).map((checkpoint) => (
                <span
                  key={checkpoint.occupancyStart}
                  className={`canvas-progress-checkpoint ${progressOccupancy >= checkpoint.occupancyStart ? "reached" : ""} ${currentPriceCheckpoint?.occupancyStart === checkpoint.occupancyStart ? "current" : ""}`}
                  style={{ left: `${checkpoint.occupancyStart * 100}%` }}
                  title={`${formatPercent(checkpoint.occupancyStart)}% · ${formatBRL(checkpoint.pricePerPixelCents)}/px`}
                >
                  <i />
                  <small>{formatPercent(checkpoint.occupancyStart)}% · {formatBRL(checkpoint.pricePerPixelCents)}/px</small>
                </span>
              ))}
            </div>
          </div>
          <div className="mural-toolbar">
            <div className="toolbar-actions">
              <button className={`tool-button ${mode === "select" ? "active" : ""}`} onClick={() => changeMode(mode === "select" ? "browse" : "select")} aria-pressed={mode === "select"}>
                {mode === "select" ? <MousePointer2 size={15} /> : <Move size={15} />}
                {mode === "select" ? "Selecionando" : "Explorar"}
              </button>
              <button className="icon-button" onClick={() => zoomTo(view.zoom * 1.5)} aria-label="Aumentar zoom" title="Aumentar zoom"><Plus size={16} /></button>
              <button className="icon-button" onClick={() => zoomTo(view.zoom / 1.5)} aria-label="Diminuir zoom" title="Diminuir zoom"><Minus size={16} /></button>
              <button className="icon-button" onClick={resetView} aria-label="Resetar visualização"><RotateCcw size={15} /></button>
              <AccountActions />
            </div>
          </div>

          <div className="mural-viewport" ref={viewportRef}>
            <svg
              ref={svgRef}
              className={`mural-svg ${mode === "select" ? "is-selecting" : ""}`}
              viewBox={viewBox}
              role="application"
              aria-label="Mural de anúncios. Arraste para explorar ou ative selecionar espaço."
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={handleWheel}
              onDragStart={(event) => event.preventDefault()}
              onSelect={(event) => event.preventDefault()}
            >
              <defs>
                <pattern id="mural-grid" width="10" height="10" patternUnits="userSpaceOnUse">
                  <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#c3c7d6" strokeWidth="0.9" />
                </pattern>
                <pattern id="mural-major-grid" width="100" height="100" patternUnits="userSpaceOnUse">
                  <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#969cb4" strokeWidth="1.8" />
                </pattern>
                <pattern id="mural-pixel-grid" width="1" height="1" patternUnits="userSpaceOnUse">
                  <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#dfe1e9" strokeWidth="0.18" />
                </pattern>
                <filter id="ad-shadow" x="-10%" y="-10%" width="120%" height="120%">
                  <feDropShadow dx="0" dy="1" stdDeviation="1" floodColor="#181925" floodOpacity="0.14" />
                </filter>
              </defs>
              <rect x={-RENDER_MARGIN_CELLS * CELL_SIZE} y={-RENDER_MARGIN_CELLS * CELL_SIZE} width={(GRID_WIDTH + RENDER_MARGIN_CELLS * 2) * CELL_SIZE} height={(GRID_HEIGHT + RENDER_MARGIN_CELLS * 2) * CELL_SIZE} fill="#f4f4f6" />
              <rect width="1000" height="1000" fill="#fbfbfc" />
              <rect width="1000" height="1000" fill="url(#mural-grid)" />
              <rect width="1000" height="1000" fill="url(#mural-major-grid)" opacity="0.85" />
              {view.zoom >= 2 && <rect width="1000" height="1000" fill="url(#mural-pixel-grid)" opacity="0.8" />}
              <rect width="1000" height="1000" fill="none" stroke="#7d849f" strokeWidth="3" />
               {publishedAdvertisements.map((ad) => (
                  <a
                    key={ad.id}
                    href={ad.destinationUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${ad.name}, ${new URL(ad.externalDestinationUrl).hostname}, ${formatInteger(ad.clickCount)} cliques e ${formatInteger(ad.impressionCount)} visualizações. Abrir site do anunciante em nova aba.`}
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") showAdvertisementTooltip(ad, event.clientX, event.clientY);
                    }}
                    onPointerMove={(event) => {
                      if (event.pointerType !== "touch") showAdvertisementTooltip(ad, event.clientX, event.clientY);
                    }}
                    onPointerLeave={() => setAdvertisementTooltip((current) => current?.advertisement.id === ad.id ? null : current)}
                    onFocus={(event) => showFocusedAdvertisementTooltip(ad, event.currentTarget)}
                    onBlur={() => setAdvertisementTooltip((current) => current?.advertisement.id === ad.id ? null : current)}
                  >
                  <g>
                    <rect x={ad.x * CELL_SIZE} y={ad.y * CELL_SIZE} width={ad.width * CELL_SIZE} height={ad.height * CELL_SIZE} fill={ad.fill} />
                    <image
                      href={`/api/advertisements/${ad.id}/image`}
                      x={ad.x * CELL_SIZE}
                      y={ad.y * CELL_SIZE}
                      width={ad.width * CELL_SIZE}
                      height={ad.height * CELL_SIZE}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </g>
                </a>
              ))}
              {selection && editorOpen && selectionIsValid && editorPreview && (
                <g pointerEvents="none">
                  <defs>
                    <clipPath id="editor-preview-clip">
                      <rect x={selection.x * CELL_SIZE} y={selection.y * CELL_SIZE} width={selection.width * CELL_SIZE} height={selection.height * CELL_SIZE} />
                    </clipPath>
                  </defs>
                  <rect x={selection.x * CELL_SIZE} y={selection.y * CELL_SIZE} width={selection.width * CELL_SIZE} height={selection.height * CELL_SIZE} fill="#181925" fillOpacity="0.08" />
                  <image
                    href={editorPreview.imageUrl}
                    x={selection.x * CELL_SIZE}
                    y={selection.y * CELL_SIZE}
                    width={selection.width * CELL_SIZE}
                    height={selection.height * CELL_SIZE}
                    preserveAspectRatio="xMidYMid slice"
                    clipPath="url(#editor-preview-clip)"
                    style={{ imageRendering: "auto" }}
                  />
                </g>
              )}
              {selection && (
                <g pointerEvents="none">
                  <rect x={selection.x * CELL_SIZE} y={selection.y * CELL_SIZE} width={selection.width * CELL_SIZE} height={selection.height * CELL_SIZE} fill={selectionIsValid ? "#918df6" : "#ff3e00"} fillOpacity="0.18" stroke={selectionIsValid ? "#766fe2" : "#ff3e00"} strokeWidth="2" strokeDasharray="7 5" />
                </g>
              )}
              {activeReservation && (
                <g pointerEvents="none">
                  <rect x={activeReservation.area.x * CELL_SIZE + 2} y={activeReservation.area.y * CELL_SIZE + 2} width={activeReservation.area.width * CELL_SIZE - 4} height={activeReservation.area.height * CELL_SIZE - 4} fill="#ffa600" fillOpacity="0.18" stroke="#c47a00" strokeWidth="2" strokeDasharray="4 4" />
                </g>
              )}
            </svg>
            {advertisementTooltip && (
              <div
                className="advertisement-tooltip"
                style={{ left: advertisementTooltip.left, top: advertisementTooltip.top }}
                role="status"
              >
                <div className="advertisement-tooltip-heading">
                  <strong>{advertisementTooltip.advertisement.name}</strong>
                  <ArrowUpRight size={14} />
                </div>
                <span className="advertisement-tooltip-link">
                  <Link2 size={12} />
                  {new URL(advertisementTooltip.advertisement.externalDestinationUrl).hostname.replace(/^www\./, "")}
                </span>
                <div className="advertisement-tooltip-stats">
                  <span><MousePointerClick size={12} /> {formatInteger(advertisementTooltip.advertisement.clickCount)} cliques</span>
                  <span><Eye size={12} /> {formatInteger(advertisementTooltip.advertisement.impressionCount)} visualizações</span>
                </div>
                <small>Clique para visitar o site</small>
              </div>
            )}
            <div className="mural-scale"><ZoomIn size={13} /> {Math.round(view.zoom * 100)}%</div>
          </div>
          <Link className="mural-about-button" href="/sobre">
            O que é isso? <ArrowUpRight size={16} />
          </Link>
        </div>

        <aside className="selection-panel">
          <PurchaseProgress stage={activeReservation ? "payment" : editorOpen ? "advertisement" : "area"} />
          <div className="selection-panel-top">
            <span className="eyebrow">{mode === "select" ? "Modo compra" : "Comece por aqui"}</span>
            <h3>{selection ? "Seu espaço" : "Compre um pedaço da internet."}</h3>
            <p>{selection ? "Este é o valor final do seu espaço." : "Escolha uma área livre. Você verá o tamanho e o preço antes de decidir."}</p>
          </div>

           {activeReservation && (
             <div className="reservation-status">
               <span className="eyebrow"><Check size={13} /> Compra iniciada</span>
               <strong>A área continua livre até o pagamento.</strong>
               <p>O preço foi congelado. Quem tiver o Pix aprovado primeiro fica com o espaço.</p>
               <small>Expira em {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(activeReservation.expiresAt))}</small>
               <button className="primary-button" onClick={() => { void continueCheckout(); }}>Continuar pagamento Pix</button>
               <button className="text-button" onClick={() => { void cancelActiveReservation(); }}>Cancelar compra</button>
             </div>
           )}
           {selection ? (
            <div className="selection-details">
              <div className="selection-size"><span>Área selecionada</span><strong>{getSelectionLabel(selection)} px</strong><small>{formatInteger(selection.width * selection.height)} células · {formatInteger(selection.width * selection.height * CELL_SIZE * CELL_SIZE)} pixels</small></div>
              {selectionError || selectionOccupied ? (
                <div className="selection-alert error">{selectionMessage || selectionError?.message || "Essa área já está ocupada."}</div>
              ) : quoteLoading ? (
                <div className="quote-loading"><span className="loading-pulse" /> Calculando cotação...</div>
              ) : quote ? (
                <div className="quote-box">
                  <div><span>Preço atual</span><strong>{formatBRL(quote.finalPriceCents)}</strong></div>
                  <div className="quote-line"><span>Preço base</span><span>{formatBRL(quote.basePriceCents)}</span></div>
                  {quote.sizeDiscountCents > 0 && <div className="quote-line discount"><span>Desconto por área</span><span>− {formatBRL(quote.sizeDiscountCents)}</span></div>}
                  <div className="quote-line"><span>Ocupação atual</span><span>{formatPercent(quote.currentOccupancy)}%</span></div>
                </div>
              ) : null}
              {selectionMessage && !selectionError && !selectionOccupied && <div className="selection-alert error">{selectionMessage}</div>}
              {!editorOpen && (
                <button className="primary-button full-width" disabled={!selectionIsValid || !quote} onClick={() => { void beginEditor(); }}>
                  Adicionar imagem e detalhes <ArrowUpRight size={16} />
                </button>
              )}
              {editorOpen && quote && selectionIsValid && (
                 <AdvertisementEditor area={selection} quote={quote} onBack={handleEditorBack} onPreviewChange={handleEditorPreviewChange} onReserve={handleReservation} />
              )}
              {!editorOpen && <button className="text-button" onClick={() => { selectionRef.current = null; setSelection(null); setQuote(null); setEditorPreview(null); setSelectionMessage(""); }}>Escolher outra área</button>}
            </div>
          ) : (
            <>
              <div className="mini-price"><span>A partir de</span><strong>{formatBRL(activeQuote.finalPriceCents)}</strong><small>para um espaço de 10 × 10 px</small></div>
              <button className="primary-button full-width" onClick={() => changeMode("select")}>
                Selecionar espaço <ArrowUpRight size={16} />
              </button>
              <div className="selection-perks"><span><Check size={14} /> Publicação permanente</span><span><Check size={14} /> Logo e link próprios</span><span><Check size={14} /> Analytics do anúncio</span></div>
            </>
          )}
          <div className="next-tier"><span className="next-tier-icon"><ChevronDown size={15} /></span><span><strong>Próximo aumento em {formatInteger(activeQuote.nextTier?.pixelsUntil ?? 0)} pixels</strong><small>O preço acompanha o crescimento do mural.</small></span></div>
        </aside>
      </div>
    </section>
  );
}
