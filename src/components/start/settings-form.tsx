"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { LoadingBlocks } from "@/components/tabletime/guest-screen";
import { pinHeaders } from "@/components/tabletime/host-gate";
import { apiRequest, type ApiResult } from "@/lib/client-api";
import { saveHostPin } from "@/lib/host-session";
import { checkMenu, checkTables, typedSpend, type MenuDraft, type TableCount } from "@/lib/restaurant-input";
import { formError, ownerLanguage, type FormError } from "@/lib/i18n/start-text";
import { cn } from "@/lib/utils";
import { FieldError, fieldProblem, type Field } from "./field-error";
import { NewPins } from "./new-pins";
import { MenuEditor, inputClass, newMenuRow, rowsToMenu, type MenuRow } from "./menu-editor";
import { TableCountEditor, countsToRecord, recordToCounts } from "./table-count-editor";
import { zoneOptions } from "./time-zones";

type Settings = {
  name: string;
  avgCheckPerPerson: number;
  timeZone: string;
  tables: TableCount[];
  minimums: Record<number, number>;
  menu: MenuDraft[];
  editable: boolean;
};

type Form = { name: string; spend: string; zone: string; tables: Record<number, number>; menu: MenuRow[] };

const toForm = (s: Settings): Form => ({
  name: s.name,
  spend: String(s.avgCheckPerPerson),
  zone: s.timeZone,
  tables: countsToRecord(s.tables),
  menu: s.menu.map((item) => ({ ...newMenuRow(item.group), id: item.id, name: item.name, price: String(item.price), description: item.description })),
});

// Owner settings: name, spend per guest, time zone, tables and menu. Tables with guests at them
// can't be removed (the − button stops there, and the server checks again).
export function SettingsForm({
  slug,
  pin,
  onLock,
}: {
  slug: string;
  pin: string;
  onLock: (message: string | null) => void;
}) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleFailure = useCallback(
    (result: Extract<ApiResult<unknown>, { ok: false }>) => {
      if (result.status === 401 || (result.status === 403 && !result.error.includes("demo"))) {
        onLock(result.status === 401 ? "Your PIN is no longer valid. Please enter it again." : result.error);
        return true;
      }
      return false;
    },
    [onLock],
  );

  const load = useCallback(async () => {
    const result = await apiRequest<Settings>(`/api/r/${slug}/settings`, { headers: pinHeaders(pin) });
    if (result.ok) {
      setSettings(result.data);
      setForm(toForm(result.data));
      setLoadError(null);
    } else if (!handleFailure(result)) {
      setLoadError(result.error);
    }
  }, [slug, pin, handleFailure]);

  // A new owner PIN is not a reason to load again: that would undo what is typed but not saved yet.
  const ownPinChanged = useRef(false);
  useEffect(() => {
    if (ownPinChanged.current) {
      ownPinChanged.current = false;
      return;
    }
    // Fetching on mount; state is set once the request answers.
    void load();
  }, [load]);

  if (loadError) {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="rounded-lg bg-alert-tint px-4 py-3 font-medium text-alert">{loadError}</p>
        <Button onClick={() => void load()} className="h-12">Try again</Button>
      </div>
    );
  }
  if (!settings || !form) return <LoadingBlocks label="Loading settings…" />;

  const change = (next: Partial<Form>) => {
    setForm({ ...form, ...next });
    setSaved(false);
  };

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    const menu = rowsToMenu(form.menu);
    const tables = recordToCounts(form.tables);
    const typed = fieldProblem(form.name, form.spend);
    if (typed) return setError(typed.error, typed.field);
    const problem = [checkTables(tables), checkMenu(menu)].find((c) => !c.ok);
    if (problem && !problem.ok) return setError(problem.error);

    setSaving(true);
    setError(null);
    const result = await apiRequest<Settings>(`/api/r/${slug}/settings`, {
      method: "POST",
      headers: { ...pinHeaders(pin), "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.name, avgCheckPerPerson: typedSpend(form.spend), timeZone: form.zone, tables, menu }),
    });
    setSaving(false);
    if (result.ok) {
      setSettings(result.data);
      setForm(toForm(result.data));
      setSaved(true);
    } else if (!handleFailure(result)) {
      setError(result.error);
      // A table may have filled up since we loaded: refresh what can be removed.
      if (result.status === 409) {
        const fresh = await apiRequest<Settings>(`/api/r/${slug}/settings`, { headers: pinHeaders(pin) });
        if (fresh.ok) setSettings(fresh.data);
      }
    }
  }

  const readOnly = !settings.editable;

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-8">
      <div>
        <p className="font-semibold text-ink">{settings.name}</p>
        <h1 className="mt-1 text-5xl leading-none font-extrabold text-navy">Settings</h1>
        <p className="mt-2 text-muted-foreground">
          {readOnly ? "The demo restaurant stays as it is, so everyone sees the same thing." : "Changes show up for guests right away."}
        </p>
      </div>

      <fieldset disabled={readOnly} className="flex flex-col gap-12">
        <section className="flex flex-col gap-5">
          <h2 className="text-2xl font-bold text-navy">Restaurant</h2>
          <label className="flex flex-col gap-2">
            <span className="font-semibold text-navy">Restaurant name</span>
            <input
              ref={nameBox}
              value={form.name}
              onChange={(e) => change({ name: e.target.value })}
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
                  value={form.spend}
                  onChange={(e) => change({ spend: e.target.value })}
                  aria-invalid={badField === "spend"}
                  aria-describedby={badField === "spend" ? "spend-error" : undefined}
                  className={cn(inputClass, "h-13 w-full rounded-lg bg-foam pl-8")}
                />
              </span>
            </label>
            <label className="flex flex-col gap-2">
              <span className="font-semibold text-navy">Time zone</span>
              <select value={form.zone} onChange={(e) => change({ zone: e.target.value })} className={cn(inputClass, "h-13 rounded-lg bg-foam px-3")}>
                {zoneOptions(form.zone).map((z) => (
                  <option key={z.id} value={z.id}>{z.label}</option>
                ))}
              </select>
            </label>
          </div>
          {badField === "spend" && error && <FieldError id="spend-error" error={error} />}
        </section>

        <section className="flex flex-col gap-4">
          <div>
            <h2 className="text-2xl font-bold text-navy">Tables</h2>
            {Object.values(settings.minimums).some((n) => n > 0) && (
              <p className="mt-1 text-sm text-muted-foreground">Tables with guests at them can&apos;t be removed until they&apos;re free.</p>
            )}
          </div>
          <TableCountEditor counts={form.tables} minimums={settings.minimums} onChange={(tables) => change({ tables })} />
        </section>

        <section className="flex flex-col gap-4">
          <div>
            <h2 className="text-2xl font-bold text-navy">Order while you wait</h2>
            <p className="mt-1 text-sm text-muted-foreground">Drinks and starters guests can order from the line.</p>
          </div>
          <MenuEditor rows={form.menu} onChange={(menu) => change({ menu })} />
        </section>
      </fieldset>

      {error && !badField && <FieldError error={error} />}
      {saved && (
        <p role="status" className="rounded-lg bg-sea-tint px-4 py-3 text-sm font-medium text-navy">Saved.</p>
      )}

      <div className="flex flex-col gap-12">
        {!readOnly && (
          <Button type="submit" disabled={saving} className="h-13 text-lg">
            {saving ? "Saving…" : "Save changes"}
          </Button>
        )}
        {!readOnly && (
          <NewPins
            slug={slug}
            pin={pin}
            onOwnerPin={(next) => {
              ownPinChanged.current = true;
              saveHostPin(slug, next, "owner");
            }}
            onFailure={handleFailure}
          />
        )}
        <Link href={`/host/${slug}`} className="self-start font-semibold text-coral-deep underline-offset-4 hover:underline">
          Back to the host stand
        </Link>
      </div>
    </form>
  );
}
