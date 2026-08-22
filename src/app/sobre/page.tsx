import {
  ArrowLeft,
  ArrowRight,
  HeartHandshake,
  Image as ImageIcon,
  Link2,
  MousePointer2,
  SquareDashedMousePointer,
} from "lucide-react";
import Link from "next/link";

export default function AboutPage() {
  return (
    <main className="about-page">
      <nav className="site-nav page-width about-nav">
        <Link className="brand" href="/" aria-label="Voltar ao mural">
          <span>1milhaodepixels</span>
        </Link>
        <Link className="text-arrow" href="/"><ArrowLeft size={15} /> Voltar ao mural</Link>
      </nav>

      <div className="about-shell page-width">
        <section className="about-hero">
          <div className="about-kicker"><span className="live-dot" /> sobre o mural</div>
          <h1>Um milhão de pixels.<br /><em>Uma tela em branco.</em></h1>
          <p className="about-lede">
            Em 2005, um estudante vendeu um milhão de pixels por um dólar cada.
            A ideia virou uma das histórias mais lendárias da internet.
          </p>
        </section>

        <section className="about-origin" aria-label="A origem do projeto">
          <div className="about-origin-number">1.000.000</div>
          <div>
            <span className="about-label">o reboot de 2026</span>
            <p>Agora a tela está de volta: um espaço digital coletivo para ideias, pessoas, marcas e um pouco de caos.</p>
          </div>
        </section>

        <section className="about-impact" aria-label="Compromisso com a proteção animal">
          <div className="about-impact-icon"><HeartHandshake size={24} /></div>
          <div>
            <span className="about-label">impacto que sai da tela</span>
            <h2>50% do valor arrecadado vai ajudar animais.</h2>
            <p>
              Metade do valor arrecadado com a venda dos pixels será destinada a uma ONG de proteção animal.
              A organização apoiada e os repasses serão divulgados por aqui com transparência.
            </p>
          </div>
          <strong>50%</strong>
        </section>

        <section className="about-how">
          <div className="about-section-heading">
            <span className="about-label">como funciona</span>
            <h2>Você escolhe o espaço.<br /><em>O mural guarda a história.</em></h2>
          </div>

          <div className="about-steps">
            <article className="about-step">
              <span className="about-step-number">01</span>
              <div className="about-step-icon about-icon-lavender"><SquareDashedMousePointer size={18} /></div>
              <h3>Uma grade de 1000 × 1000</h3>
              <p>O mural tem um milhão de pixels. Cada área livre pode virar o seu espaço na internet.</p>
            </article>
            <article className="about-step">
              <span className="about-step-number">02</span>
              <div className="about-step-icon about-icon-sky"><MousePointer2 size={18} /></div>
              <h3>Blocos de 10 × 10</h3>
              <p>Escolha qualquer área disponível, aumente ou diminua o zoom e encontre o lugar certo.</p>
            </article>
            <article className="about-step">
              <span className="about-step-number">03</span>
              <div className="about-step-icon about-icon-mint"><ImageIcon size={18} /></div>
              <h3>Deixe a sua marca</h3>
              <p>Adicione uma imagem, um título, um link ou uma cor neon. Depois, aquele espaço é seu.</p>
            </article>
          </div>
        </section>

        <section className="about-invitation">
          <div>
            <span className="about-label">um pedaço da internet</span>
            <h2>O que você vai colocar aqui?</h2>
            <p>Uma ideia, um projeto, uma assinatura ou algo que só precisava existir.</p>
          </div>
          <Link className="primary-button" href="/">
            Escolher meu espaço <ArrowRight size={16} />
          </Link>
        </section>

        <footer className="about-footer">
          <span><Link className="brand" href="/"><span>1milhaodepixels</span></Link></span>
          <span><Link href="/"><Link2 size={13} /> voltar para o mural</Link></span>
        </footer>
      </div>
    </main>
  );
}
