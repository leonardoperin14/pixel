import { Check } from "lucide-react";

type PurchaseStage = "area" | "advertisement" | "payment" | "confirmed";

const steps = [
  { id: "area", label: "Espaço" },
  { id: "advertisement", label: "Anúncio" },
  { id: "payment", label: "Pagamento" },
] as const;

const stageIndex: Record<PurchaseStage, number> = {
  area: 0,
  advertisement: 1,
  payment: 2,
  confirmed: 3,
};

export default function PurchaseProgress({ stage }: { stage: PurchaseStage }) {
  const activeIndex = stageIndex[stage];

  return (
    <ol className="purchase-progress" aria-label="Etapas da compra">
      {steps.map((step, index) => {
        const complete = index < activeIndex;
        const current = index === activeIndex;
        return (
          <li
            className={`${complete ? "is-complete" : ""} ${current ? "is-current" : ""}`.trim()}
            key={step.id}
            aria-current={current ? "step" : undefined}
          >
            <span>{complete ? <Check size={12} strokeWidth={3} /> : index + 1}</span>
            <small>{step.label}</small>
          </li>
        );
      })}
    </ol>
  );
}
