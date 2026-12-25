import { checkName, checkSpend, typedSpend } from "@/lib/restaurant-input";
import type { FormError } from "@/lib/i18n/start-text";

export type Field = "name" | "spend";

// The first of the two typed boxes that needs fixing, so the message can sit under it.
export function fieldProblem(name: string, spend: string): { field: Field; error: string } | null {
  const checkedName = checkName(name);
  if (!checkedName.ok) return { field: "name", error: checkedName.error };
  const checkedSpend = checkSpend(typedSpend(spend));
  return checkedSpend.ok ? null : { field: "spend", error: checkedSpend.error };
}

// Used by /start and owner settings. `id` ties the message to its box (aria-describedby).
export function FieldError({ id, error }: { id?: string; error: FormError }) {
  return (
    <p id={id} role="alert" lang={error.lang} className="rounded-lg bg-alert-tint px-4 py-3 text-sm font-medium text-alert">
      {error.text}
    </p>
  );
}
