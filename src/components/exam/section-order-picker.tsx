"use client";

import { useState } from "react";

/** Lets the candidate pick a section order (NMAT style). Submits it as repeated `sectionOrder` fields. */
export function SectionOrderPicker({ orders }: { orders: string[][] }) {
  const [choice, setChoice] = useState(0);
  return (
    <fieldset className="rounded-2xl bg-exam-tint p-5">
      <legend className="float-left w-full text-lg font-bold">Choose your section order</legend>
      <p className="mb-3 text-sm text-gray-700">This cannot be changed once the test begins.</p>
      <div className="space-y-2">
        {orders.map((order, i) => (
          <label key={order.join("|")} className="flex cursor-pointer items-start gap-3 rounded-xl bg-card px-4 py-3 has-checked:ring-2 has-checked:ring-exam-primary">
            <input type="radio" name="sectionOrderChoice" checked={choice === i} onChange={() => setChoice(i)} className="mt-0.5 size-5 shrink-0 accent-exam-primary" />
            <span>{order.map((n, j) => `${j + 1}. ${n}`).join("   →   ")}</span>
          </label>
        ))}
      </div>
      {orders[choice]?.map((name, j) => <input key={j} type="hidden" name="sectionOrder" value={name} />)}
    </fieldset>
  );
}
