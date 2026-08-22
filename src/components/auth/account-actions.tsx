"use client";

import { LogIn, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type CurrentUser = { email: string };

export default function AccountActions({ light = false }: { light?: boolean }) {
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => response.json() as Promise<{ user?: CurrentUser | null }>)
      .then((data) => {
        if (active) setUser(data.user ?? null);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => { active = false; };
  }, []);

  async function logout() {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) return;
    setUser(null);
    router.push("/");
    router.refresh();
  }

  if (!loaded) return <span className="account-actions-placeholder" aria-hidden="true" />;

  return (
    <div className={`account-actions ${light ? "account-actions-light" : ""}`}>
      {user ? (
        <>
          <Link href="/dashboard">Dashboard</Link>
          <button type="button" onClick={() => { void logout(); }}><LogOut size={13} /> Sair</button>
        </>
      ) : (
        <Link href="/login"><LogIn size={13} /> Entrar</Link>
      )}
    </div>
  );
}
