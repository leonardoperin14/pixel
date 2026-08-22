import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ArrowUpRight, Eye, MapPin } from "lucide-react";
import { notFound } from "next/navigation";

import { CELL_SIZE } from "@/lib/config/mural";
import { getDatabase, loadPersistentAdvertisementBySlug, type PersistentAdvertisement } from "@/lib/server/database";

type AdvertisementPageProps = { params: Promise<{ slug: string }> };

type PublicAdvertisement = { kind: "persistent"; ad: PersistentAdvertisement };

async function findPublicAdvertisement(slug: string): Promise<PublicAdvertisement | null> {
  const db = await getDatabase();
  if (db) {
    const persistent = await loadPersistentAdvertisementBySlug(db, slug);
    if (persistent) return { kind: "persistent", ad: persistent };
  }
  return null;
}

export async function generateMetadata({ params }: AdvertisementPageProps): Promise<Metadata> {
  const { slug } = await params;
  const publicAd = await findPublicAdvertisement(slug);
  if (!publicAd) return { title: "Anúncio — mural." };
  const name = publicAd.ad.title;
  return { title: `${name} — mural.`, description: publicAd.ad.description };
}

export default async function AdvertisementPage({ params }: AdvertisementPageProps) {
  const { slug } = await params;
  const publicAd = await findPublicAdvertisement(slug);
  if (!publicAd) notFound();
  const name = publicAd.ad.title;
  const description = publicAd.ad.description;
  const x = publicAd.ad.x;
  const y = publicAd.ad.y;
  const width = publicAd.ad.width;
  const height = publicAd.ad.height;
  const visitHref = `/go/${publicAd.ad.id}`;
  const impressionCount = publicAd.ad.impressionCount;

  return (
    <main className="ad-page">
      <nav className="site-nav page-width"><Link className="brand" href="/"><span>1milhaodepixels</span></Link><Link className="text-arrow" href="/"><ArrowLeft size={15} /> Voltar ao mural</Link></nav>
      <section className="ad-detail page-width">
         <div className="ad-detail-art"><Image src={`/api/advertisements/${publicAd.ad.id}/image`} alt="" fill unoptimized sizes="(max-width: 700px) 100vw, 50vw" /></div>
         <div className="ad-detail-copy"><span className="eyebrow">Anúncio publicado</span><h1>{name}</h1><p className="ad-description">{description}</p><p className="ad-long-copy">Um espaço permanente no mural para uma ideia que está em movimento. Descubra o trabalho de {name} e acompanhe o que vem por aí.</p><a className="primary-button" href={visitHref}>Visitar site <ArrowUpRight size={16} /></a><div className="ad-meta"><span><MapPin size={14} /> posição {x * CELL_SIZE}, {y * CELL_SIZE}</span><span><Eye size={14} /> {new Intl.NumberFormat("pt-BR").format(impressionCount)} visualizações</span><span>{width * CELL_SIZE} × {height * CELL_SIZE} px</span></div></div>
      </section>
    </main>
  );
}
