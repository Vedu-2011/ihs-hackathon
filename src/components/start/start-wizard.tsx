"use client";

import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/client-api";
import { checkMenu, checkName, checkSpend, checkTables } from "@/lib/restaurant-input";
import type { Role } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { MenuEditor, inputClass, rowsToMenu, type MenuRow } from "./menu-editor";
import { StartDone } from "./start-done";
import { TableCountEditor, recordToCounts } from "./table-count-editor";

export type Opened = { slug: string; name: string; pins: Record<Role, string> };

const ZONES: { id: string; label: string }[] = [
  { id: "America/Los_Angeles", label: "Pacific" },
  { id: "America/Denver", label: "Mountain" },
  { id: "America/Phoenix", label: "Arizona" },
  { id: "America/Chicago", label: "Central" },
  { id: "America/New_York", label: "Eastern" },
  { id: "America/Anchorage", label: "Alaska" },
  { id: "Pacific/Honolulu", label: "Hawaii" },
];

function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ZONES[0].id;
  } catch {
    return ZONES[0].id;
  }
}

const STEPS = ["Restaurant", "Tables", "Menu"] as const;

export function StartWizard() {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [spend, setSpend] = useState("30");
  const [zone, setZone] = useState(browserZone);
  const [tables, setTables] = useState<Record<number, number>>({ 2: 4, 4: 4, 6: 2, 8: 0 });
  const [menu, setMenu] = useState<MenuRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [opened, setOpened] = useState<Opened | null>(null);

  if (opened) return <StartDone opened={opened} />;

  const zones = ZONES.some((z) => z.id === zone) ? ZONES : [{ id: zone, label: zone.replace(/_/g, " ") }, ...ZONES];

  function next(event: React.FormEvent) {
    event.preventDefault();
    const problem =
      step === 0
        ? [checkName(name), checkSpend(spend)].find((c) => !c.ok)
        : step === 1
          ? [checkTables(recordToCounts(tables))].find((c) => !c.ok)
          : undefined;
    if (problem && !problem.ok) return setError(problem.error);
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
      avgCheckPerPerson: Number(spend),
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
            className="flex size-11 items-center justify-center rounded-full bg-foam text-navy hover:bg-sea-tint"
          >
            <ArrowLeft className="size-5" aria-hidden />
          </button>
        ) : null}
        <ol className="flex flex-1 gap-2" aria-label="Steps">
          {STEPS.map((label, i) => (
            <li key={label} className="flex flex-1 flex-col gap-1.5" aria-current={i === step ? "step" : undefined}>
              <span className={cn("h-1.5 rounded-full", i <= step ? "bg-coral" : "bg-foam")} />
              <span className={cn("text-xs font-semibold", i === step ? "text-navy" : "text-muted-foreground")}>{label}</span>
            </li>
          ))}
        </ol>
      </div>

      {step === 0 && (
        <section className="flex flex-col gap-5">
          <h1 className="text-4xl leading-tight font-extrabold text-navy">Open your line</h1>
          <label className="flex flex-col gap-2">
            <span className="font-semibold text-navy">Restaurant name</span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Copper Kettle Diner"
              maxLength={60}
              autoComplete="organization"
              className={cn(inputClass, "h-13 rounded-2xl bg-foam px-4")}
            />
          </label>
          <div className="grid grid-cols-[8rem_1fr] gap-3">
            <label className="flex flex-col gap-2">
              <span className="font-semibold text-navy">Spend per guest</span>
              <span className="relative">
                <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-navy">$</span>
                <input
                  inputMode="decimal"
                  value={spend}
                  onChange={(e) => setSpend(e.target.value.replace(/[^\d.]/g, ""))}
                  className={cn(inputClass, "h-13 w-full rounded-2xl bg-foam pl-8")}
                />
              </span>
            </label>
            <label className="flex flex-col gap-2">
              <span className="font-semibold text-navy">Time zone</span>
              <select value={zone} onChange={(e) => setZone(e.target.value)} className={cn(inputClass, "h-13 rounded-2xl bg-foam px-3")}>
                {zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="-mt-2 text-sm text-muted-foreground">Spend per guest puts a dollar figure on every party that walks away.</p>
        </section>
      )}

      {step === 1 && (
        <section className="flex flex-col gap-5">
          <div>
            <h1 className="text-4xl leading-tight font-extrabold text-navy">Your tables</h1>
            <p className="mt-2 text-muted-foreground">Count them by how many people they seat. You can change this later.</p>
          </div>
          <TableCountEditor counts={tables} onChange={setTables} />
        </section>
      )}

      {step === 2 && (
        <section className="flex flex-col gap-5">
          <div>
            <h1 className="text-4xl leading-tight font-extrabold text-navy">A few drinks or starters</h1>
            <p className="mt-2 text-muted-foreground">Optional. Guests can order these while they wait, so food is ready when they sit.</p>
          </div>
          <MenuEditor rows={menu} onChange={setMenu} />
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-alert-tint px-4 py-3 text-sm font-medium text-alert">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={saving} className="h-13 text-lg">
          {step < STEPS.length - 1 ? "Next" : saving ? "Opening your line…" : "Open my line"}
        </Button>
        {step === 2 && menu.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">No menu? That&apos;s fine. You can add one later.</p>
        )}
      </div>
    </form>
  );
}
