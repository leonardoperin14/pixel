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
          <svg className="google-logo" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path fill="#4285F4" d="M21.35 12.27c0-.78-.07-1.54-.22-2.27H12v4.3h5.24a4.48 4.48 0 0 1-1.94 2.94v2.45h3.15c1.85-1.7 2.9-4.2 2.9-7.42Z" />
            <path fill="#34A853" d="M12 21.75c2.65 0 4.87-.88 6.49-2.38l-3.15-2.45c-.87.58-1.98.92-3.34.92-2.57 0-4.74-1.74-5.52-4.08H3.23v2.53A9.8 9.8 0 0 0 12 21.75Z" />
            <path fill="#FBBC05" d="M6.48 13.76a5.9 5.9 0 0 1 0-3.52V7.71H3.23a9.75 9.75 0 0 0 0 8.58l3.25-2.53Z" />
            <path fill="#EA4335" d="M12 6.16c1.45 0 2.75.5 3.77 1.48l2.83-2.83C16.87 3.22 14.65 2.25 12 2.25a9.8 9.8 0 0 0-8.77 5.46l3.25 2.53C7.26 7.9 9.43 6.16 12 6.16Z" />
          </svg>
          <span>Continuar com Google</span>
        </a>
        <p className="auth-help">Solicitamos somente seu nome, foto e e-mail verificado. Nenhuma senha é armazenada.</p>
      </div>
    </main>
  );
}
