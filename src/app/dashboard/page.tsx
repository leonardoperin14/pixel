import Link from "next/link";
import { ArrowLeft, ArrowUpRight, BarChart3, Clock3, Eye, MousePointerClick } from "lucide-react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { CELL_SIZE } from "@/lib/config/mural";
import { formatBRL } from "@/lib/domain/money";
import { getAuthenticatedUser } from "@/lib/server/auth";
import { getDatabase } from "@/lib/server/database";
import AccountActions from "@/components/auth/account-actions";

type DashboardAd = {
  id: string;
  slug: string;
  title: string;
  status: string;
  reservationStatus: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  quotedPriceCents: number | null;
  clickCount: number;
  impressionCount: number;
  publishedAt: string | null;
  expiresAt: string | null;
  destinationUrl: string;
};

type DashboardRow = {
  id: string;
  slug: string;
  title: string;
  status: string;
  reservation_status: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  quoted_price_cents: number | null;
  click_count: number;
  impression_count: number;
  published_at: string | null;
  expires_at: string | null;
  destination_url: string;
};

function statusLabel(ad: DashboardAd): string {
  if (ad.status === "CANCELLED" && ad.reservationStatus === "EXPIRED") return "Expirada";
  if (ad.status === "PUBLISHED" || ad.status === "PAID") return "Publicado";
  if (ad.status === "RESERVED") return "Pagamento pendente";
  if (ad.status === "BLOCKED") return "Bloqueado";
  return "Rascunho";
}

export default async function DashboardPage() {
  const db = await getDatabase();
  if (!db) {
    return <main className="dashboard-page"><div className="dashboard-empty"><Link className="auth-back" href="/"><ArrowLeft size={15} /> Voltar ao mural</Link><h1>Dashboard em modo local.</h1><p>Conecte o Worker ao D1 para visualizar compras e anúncios persistidos.</p></div></main>;
  }

  const cookieHeader = (await cookies()).toString();
  const user = await getAuthenticatedUser(new Request("https://mural.internal/dashboard", { headers: { cookie: cookieHeader } }), db);
  if (!user) redirect("/login");

  const result = await db.prepare(`
    SELECT
      a.id,
      a.slug,
      a.title,
      a.status,
      r.status AS reservation_status,
      a.x,
      a.y,
      a.width_cells AS width,
      a.height_cells AS height,
      a.quoted_price_cents AS quoted_price_cents,
      a.click_count,
      a.impression_count,
      a.published_at,
      r.expires_at,
      a.destination_url
    FROM advertisements a
    LEFT JOIN reservations r ON r.advertisement_id = a.id
    WHERE a.user_id = ?
    ORDER BY a.created_at DESC
  `).bind(user.id).all<{
    id: string;
    slug: string;
    title: string;
    status: string;
    reservation_status: string | null;
    x: number;
    y: number;
    width: number;
    height: number;
    quoted_price_cents: number | null;
    click_count: number;
    impression_count: number;
    published_at: string | null;
    expires_at: string | null;
    destination_url: string;
  }>();
  const ads: DashboardAd[] = result.results.map((ad: DashboardRow) => ({
    id: ad.id,
    slug: ad.slug,
    title: ad.title,
    status: ad.status,
    reservationStatus: ad.reservation_status,
    x: ad.x,
    y: ad.y,
    width: ad.width,
    height: ad.height,
    quotedPriceCents: ad.quoted_price_cents,
    clickCount: ad.click_count,
    impressionCount: ad.impression_count,
    publishedAt: ad.published_at,
    expiresAt: ad.expires_at,
    destinationUrl: ad.destination_url,
  }));
  const impressions = ads.reduce((total, ad) => total + ad.impressionCount, 0);
  const clicks = ads.reduce((total, ad) => total + ad.clickCount, 0);
  const ctr = impressions > 0 ? clicks / impressions : 0;
  const activeReservations = ads.filter((ad) => ad.status === "RESERVED" && ad.reservationStatus === "ACTIVE").length;

  return (
    <main className="dashboard-page">
      <nav className="dashboard-nav page-width"><Link className="brand" href="/"><span>1milhaodepixels</span></Link><div className="dashboard-nav-actions"><Link className="text-arrow" href="/"><ArrowLeft size={15} /> Voltar ao mural</Link><AccountActions /></div></nav>
      <section className="dashboard-shell page-width">
        <div className="dashboard-heading"><div><span className="eyebrow"><BarChart3 size={13} /> Área do anunciante</span><h1>Seus anúncios.</h1><p>Acompanhe pagamentos, publicação e os sinais de interesse do seu espaço.</p></div><span className="dashboard-email">{user.email}</span></div>
        <div className="dashboard-metrics">
          <div><span>Anúncios</span><strong>{ads.length}</strong></div>
          <div><span>Compras em andamento</span><strong>{activeReservations}</strong></div>
          <div><span>Visualizações</span><strong>{new Intl.NumberFormat("pt-BR").format(impressions)}</strong></div>
          <div><span>CTR</span><strong>{new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 }).format(ctr)}</strong></div>
        </div>
        <div className="dashboard-list">
          {ads.length === 0 ? <div className="dashboard-empty-list"><h2>Seu primeiro espaço começa no mural.</h2><p>Escolha uma área livre e prepare seu anúncio.</p><Link className="primary-button" href="/">Comprar espaço <ArrowUpRight size={16} /></Link></div> : ads.map((ad) => (
            <article className="dashboard-ad" key={ad.id}>
              <div className="dashboard-ad-art"><span>{ad.title.slice(0, 2).toUpperCase()}</span></div>
              <div className="dashboard-ad-main"><div className="dashboard-ad-top"><div><h2>{ad.title}</h2><span className={`status-pill status-${ad.status.toLowerCase()}`}>{statusLabel(ad)}</span></div><Link href={`/a/${ad.slug}`} aria-label={`Abrir página de ${ad.title}`}><ArrowUpRight size={17} /></Link></div><p>{ad.width * CELL_SIZE} × {ad.height * CELL_SIZE} px · posição {ad.x * CELL_SIZE}, {ad.y * CELL_SIZE}</p><div className="dashboard-ad-meta"><span>{ad.quotedPriceCents === null ? "Preço não definido" : formatBRL(ad.quotedPriceCents)}</span>{ad.expiresAt && ad.status === "RESERVED" && <span><Clock3 size={13} /> expira {new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(ad.expiresAt))}</span>}{ad.publishedAt && <span>publicado {new Intl.DateTimeFormat("pt-BR").format(new Date(ad.publishedAt))}</span>}</div></div>
              <div className="dashboard-ad-stats"><a href={ad.destinationUrl} target="_blank" rel="noreferrer" title={ad.destinationUrl}>{new URL(ad.destinationUrl).hostname}</a><span><Eye size={14} /> {ad.impressionCount} visualizações</span><span><MousePointerClick size={14} /> {ad.clickCount} cliques</span></div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
