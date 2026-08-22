import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { sanitizeReturnTo } from "@/lib/server/auth";

type LoginPageProps = { searchParams: Promise<{ returnTo?: string; error?: string }> };

const errorMessages: Record<string, string> = {
  invalid_state: "A tentativa de acesso expirou ou não pôde ser validada. Tente novamente.",
  email_not_verified: "Use uma conta Google com e-mail verificado.",
  account_conflict: "Esse e-mail já está vinculado a outra conta Google.",
  database_unavailable: "O acesso está temporariamente indisponível.",
  oauth_failed: "Não foi possível concluir o acesso com Google.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const returnTo = sanitizeReturnTo(params.returnTo);
  const googleUrl = `/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`;
  return (
    <main className="auth-page">
      <div className="auth-card">
        <Link className="auth-back" href={returnTo}><ArrowLeft size={15} /> Voltar ao mural</Link>
        <div className="auth-brand"><span>1milhaodepixels</span></div>
        <span className="eyebrow">Acesso seguro</span>
        <h1>Entre para comprar seu espaço.</h1>
        <p className="auth-copy">Use sua conta Google para pagar com segurança e acompanhar o anúncio depois da aprovação.</p>
        {params.error && <div className="selection-alert error">{errorMessages[params.error] ?? errorMessages.oauth_failed}</div>}
        <a className="google-login-button" href={googleUrl}>
          <span aria-hidden="true">G</span> Continuar com Google
        </a>
        <p className="auth-help">Solicitamos somente seu nome, foto e e-mail verificado. Nenhuma senha é armazenada.</p>
      </div>
    </main>
  );
}
