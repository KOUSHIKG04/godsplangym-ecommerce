"use client";
import { STATUS_LABEL } from "../../../shared/lib/orderLabels.ts";
import type { OrderStatus } from "../../../shared/types.ts";

const STEPS: OrderStatus[] = ["confirmed", "packed", "shipped", "delivered"];

export function Timeline({ status }: { status: OrderStatus }) {
  const at = STEPS.indexOf(status);
  return (
    <div className="timeline" aria-label={`Order status: ${STATUS_LABEL[status]}`}>
      {STEPS.map((s, i) => (
        <div key={s} className={at >= i ? "done" : ""}>
          {STATUS_LABEL[s]}
        </div>
      ))}
    </div>
  );
}
