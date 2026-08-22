import Link from "next/link";

import AccountActions from "@/components/auth/account-actions";
import PaymentStatus from "@/components/payment/payment-status";

type PaymentPageProps = { params: Promise<{ id: string }> };

export default async function PaymentPage({ params }: PaymentPageProps) {
  const { id } = await params;
  return (
    <main className="payment-page">
      <nav className="dashboard-nav page-width">
        <Link className="brand" href="/"><span>1milhaodepixels</span></Link>
        <AccountActions />
      </nav>
      <section className="payment-shell page-width"><PaymentStatus reservationId={id} /></section>
    </main>
  );
}
