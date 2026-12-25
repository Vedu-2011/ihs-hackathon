"use client";

import { ArrowLeft } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/client-api";
import { checkMenu, checkTables, typedSpend } from "@/lib/restaurant-input";
import type { Role } from "@/lib/roles";
import { formError, ownerLanguage, type FormError } from "@/lib/i18n/start-text";
import { cn } from "@/lib/utils";
import { FieldError, fieldProblem, type Field } from "./field-error";
import { MenuEditor, inputClass, rowsToMenu, type MenuRow } from "./menu-editor";
import { StartDone } from "./start-done";
import { TableCountEditor, recordToCounts } from "./table-count-editor";
import { useBrowserZone, zoneOptions } from "./time-zones";

export type Opened = { slug: string; name: string; pins: Record<Role, string> };

const STEPS = ["Restaurant", "Tables", "Menu"] as const;

export function StartWizard() {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [spend, setSpend] = useState("30");
  const here = useBrowserZone();
  const [pickedZone, setZone] = useState<string | null>(null);
  const zone = pickedZone ?? here;
  const [tables, setTables] = useState<Record<number, number>>({ 2: 4, 4: 4, 6: 2, 8: 0 });
  const [menu, setMenu] = useState<MenuRow[]>([]);
  const [error, setFormError] = useState<FormError | null>(null);
  // The box the problem is about, so it can say so and take the cursor. Null = the whole form.
  const [badField, setBadField] = useState<Field | null>(null);
  const nameBox = useRef<HTMLInputElement>(null);
  const spendBox = useRef<HTMLInputElement>(null);
  const setError = (text: string | null, field: Field | null = null) => {
    setFormError(text === null ? null : formError(text, ownerLanguage()));
    setBadField(field);
    if (field) (field === "name" ? nameBox : spendBox).current?.focus();
  };
  const [saving, setSaving] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);

  if (opened) return <StartDone opened={opened} />;

  const zones = zoneOptions(zone);

  function next(event: React.FormEvent) {
    event.preventDefault();
    if (step === 0) {
      const problem = fieldProblem(name, spend);
      if (problem) return setError(problem.error, problem.field);
    }
    const counted = checkTables(recordToCounts(tables));
    if (step === 1 && !counted.ok) return setError(counted.error);
    setError(null);
    if (step < STEPS.length - 1) setStep(step + 1);
    else void open(rowsToMenu(menu));
  }

  async function open(menuItems: ReturnType<typeof rowsToMenu>) {
    const checked = checkMenu(menuItems);
    if (!checked.ok) return setError(checked.error);
    setSaving(true);
    setError(null);
    const result = await postJson<Opened>("/api/restaurants", {
      name,
      avgCheckPerPerson: typedSpend(spend),
      timeZone: zone,
      tables: recordToCounts(tables),
      menu: menuItems,
    });
    setSaving(false);
    if (result.ok) setOpened(result.data);
    else setError(result.error);
  }

  return (
    <form onSubmit={next} noValidate className="flex flex-col gap-7">
      <div className="flex items-center gap-3">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => (setError(null), setStep(step - 1))}
            aria-label="Back"
            className="flex size-11 items-center justify-center rounded-lg bg-foam text-navy hover:bg-sand-deep"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>
        ) : null}
        <ol className="flex flex-1 gap-2" aria-label="Steps">
          {STEPS.map((label, i) => (
            <li key={label} className="flex flex-1 flex-col gap-1.5" aria-current={i === step ? "step" : undefined}>
              <span className={cn("h-1.5 rounded-sm", i <= step ? "bg-coral" : "bg-sand-deep")} />
              <span className={cn("text-sm font-semibold", i === step ? "text-navy" : "text-muted-foreground")}>{label}</span>
            </li>
          ))}
        </ol>
      </div>

      {step === 0 && (
        <section className="flex flex-col gap-5">
          <h1 className="text-5xl leading-none text-balance font-extrabold text-navy">Open your line</h1>
          <label className="flex flex-col gap-2">
            <span className="font-semibold text-navy">Restaurant name</span>
            <input
              ref={nameBox}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Copper Kettle Diner"
              autoComplete="organization"
              aria-invalid={badField === "name"}
              aria-describedby={badField === "name" ? "name-error" : undefined}
              className={cn(inputClass, "h-13 rounded-lg bg-foam px-4")}
            />
          </label>
          {badField === "name" && error && <FieldError id="name-error" error={error} />}
          <div className="grid grid-cols-[8rem_1fr] gap-3">
            <label className="flex flex-col gap-2">
              <span className="font-semibold text-navy">Spend per guest</span>
              <span className="relative">
                <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-navy">$</span>
                <input
                  ref={spendBox}
                  inputMode="decimal"
                  value={spend}
                  onChange={(e) => setSpend(e.target.value)}
                  aria-invalid={badField === "spend"}
                  aria-describedby={badField === "spend" ? "spend-error" : undefined}
                  className={cn(inputClass, "h-13 w-full rounded-lg bg-foam pl-8")}
                />
              </span>
            </label>
            <label className="flex flex-col gap-2">
              <span className="font-semibold text-navy">Time zone</span>
              <select value={zone} onChange={(e) => setZone(e.target.value)} className={cn(inputClass, "h-13 rounded-lg bg-foam px-3")}>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {badField === "spend" && error && <FieldError id="spend-error" error={error} />}
          <p className="-mt-2 text-sm text-muted-foreground">Spend per guest puts a dollar figure on every party that walks away.</p>
        </section>
      )}

      {step === 1 && (
        <section className="flex flex-col gap-5">
          <div>
            <h1 className="text-5xl leading-none text-balance font-extrabold text-navy">Your tables</h1>
            <p className="mt-2 text-muted-foreground">Count them by how many people they seat. You can change this later.</p>
          </div>
          <TableCountEditor counts={tables} onChange={setTables} />
        </section>
      )}

      {step === 2 && (
        <section className="flex flex-col gap-5">
          <div>
            <h1 className="text-5xl leading-none text-balance font-extrabold text-navy">A few drinks or starters</h1>
            <p className="mt-2 text-muted-foreground">Guests can order these while they wait, so food is ready when they sit. No menu yet? Leave this empty and open your line.</p>
          </div>
          <MenuEditor rows={menu} onChange={setMenu} />
        </section>
      )}

      {error && !badField && <FieldError error={error} />}

      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={saving} className="h-13 text-lg">
          {step < STEPS.length - 1 ? "Next" : saving ? "Opening your line…" : "Open my line"}
        </Button>
        {step === 2 && menu.length === 0 && (
          <p className="text-sm text-muted-foreground">No menu? That&apos;s fine. You can add one later.</p>
        )}
      </div>
    </form>
  );
}
