"use client";

import { Check, ChevronDown, Minus, Plus, UtensilsCrossed } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { postJson } from "@/lib/client-api";
import type { Party, PreorderItem } from "@/lib/party";
import { describePreorder, formatPrice, MAX_ITEM_QTY, type PreorderSummary } from "@/lib/preorder";
import { MENU_GROUPS, type MenuItem } from "@/lib/restaurants";
import { guestError } from "@/lib/i18n/guest-text";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { useGuestLanguage } from "./guest-language";

type Cart = Record<string, number>;

const cartFromItems = (items: PreorderItem[]): Cart =>
  Object.fromEntries(items.map((i) => [i.itemId, i.qty]));

// Keeps menu order so the request (and the host's view) lists items the way the menu does.
const itemsFromCart = (cart: Cart, menu: MenuItem[]): PreorderItem[] =>
  menu.filter((m) => (cart[m.id] ?? 0) > 0).map((m) => ({ itemId: m.id, qty: cart[m.id] }));

// "Order while you wait" on the guest status page (only shown while waiting).
export function PreorderPanel({
  slug,
  partyId,
  menu,
  preorder,
  order,
  cookMinutes,
  onSaved,
}: {
  slug: string;
  partyId: string;
  menu: MenuItem[];
  preorder: PreorderItem[];
  order: PreorderSummary;
  // How long the kitchen would take once it starts (it starts when the table is ready).
  cookMinutes: number | null;
  onSaved: (party: Party, order: PreorderSummary) => void;
}) {
  const { language, t } = useGuestLanguage();
  const hasOrder = order.lines.length > 0;
  const [open, setOpen] = useState(false);
  const [cart, setCart] = useState<Cart>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Next.js keeps hidden pages alive: drop a stale error / open dialog when the guest leaves.
  useLayoutEffect(() => {
    return () => {
      setError(null);
      setConfirmCancel(false);
    };
  }, []);

  const items = itemsFromCart(cart, menu);
  const total = describePreorder(items, menu).total;

  function changeQty(itemId: string, delta: number) {
    setCart((c) => ({ ...c, [itemId]: Math.min(MAX_ITEM_QTY, Math.max(0, (c[itemId] ?? 0) + delta)) }));
  }

  // Sends the whole order (replacing the old one). An empty list cancels it.
  async function save(newItems: PreorderItem[]): Promise<boolean> {
    setSending(true);
    setError(null);
    const result = await postJson<{ party: Party; order: PreorderSummary }>(
      `/api/r/${slug}/parties/${partyId}/preorder`,
      { items: newItems },
    );
    setSending(false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    onSaved(result.data.party, result.data.order);
    return true;
  }

  async function send() {
    if (await save(items)) setOpen(false);
  }

  // After cancelling, show the (empty) menu again so the guest can start over.
  async function cancelOrder() {
    const cancelled = await save([]);
    setConfirmCancel(false);
    if (cancelled) {
      setCart({});
      setOpen(true);
    }
  }

  if (!open && hasOrder) {
    return (
      <section className="w-full rounded-3xl bg-surface p-5 text-left shadow-soft">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-sea-deep text-surface">
            <Check className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-lg leading-snug font-bold">{t.order.savedTitle}</h2>
            <p className="text-sm text-muted-foreground">
              {cookMinutes !== null && `${t.order.cookTime(cookMinutes)} `}
              {t.order.canChange}
            </p>
          </div>
        </div>
        <OrderLines order={order} className="mt-4" />
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-alert-tint px-3 py-2 text-center text-sm text-alert">
            {guestError(error, language)}
          </p>
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            className="h-11 text-base"
            disabled={sending}
            onClick={() => {
              setCart(cartFromItems(preorder));
              setError(null);
              setOpen(true);
            }}
          >
            {t.order.edit}
          </Button>
          <Button
            variant="ghost"
            className="h-11 text-base text-alert hover:bg-alert-tint hover:text-alert"
            disabled={sending}
            onClick={() => {
              setError(null);
              setConfirmCancel(true);
            }}
          >
            {t.order.cancel}
          </Button>
        </div>
        <ConfirmDialog
          open={confirmCancel}
          title={t.order.cancelTitle}
          message={t.order.cancelMessage}
          confirmLabel={t.order.cancelConfirm}
          busyLabel={t.order.cancelling}
          cancelLabel={t.order.keep}
          busy={sending}
          onConfirm={cancelOrder}
          onCancel={() => setConfirmCancel(false)}
        />
      </section>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-4 rounded-3xl bg-surface p-4 text-left shadow-soft transition-[box-shadow,transform] duration-150 ease-out hover:shadow-lift active:scale-[0.99]"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-coral text-navy">
          <UtensilsCrossed className="size-5" aria-hidden />
        </span>
        <span className="flex-1">
          <span className="block font-display text-xl font-bold text-navy">{t.order.title}</span>
          <span className="block text-sm text-muted-foreground">{t.order.subtitle}</span>
        </span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foam text-navy">
          <ChevronDown className="size-5" aria-hidden />
        </span>
      </button>
    );
  }

  const sendLabel = sending
    ? t.order.sending
    : items.length === 0 && hasOrder
      ? t.order.removeOrder
      : t.order.send;

  return (
    <section className="flex w-full flex-col gap-5 text-left" aria-label={t.order.title}>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl text-left"
        aria-expanded
      >
        <span className="font-display text-2xl font-bold text-navy">{t.order.title}</span>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-navy shadow-soft">
          <ChevronDown className="size-5 rotate-180" aria-hidden />
        </span>
      </button>

      {MENU_GROUPS.filter((group) => menu.some((m) => m.group === group)).map((group) => (
        <div key={group} className="flex flex-col gap-2">
          <h3 className="text-sm font-bold tracking-wide text-coral-deep uppercase">{t.order.groups[group]}</h3>
          <ul className="flex flex-col gap-2">
            {menu
              .filter((m) => m.group === group)
              .map((item) => (
                <MenuRow key={item.id} item={item} qty={cart[item.id] ?? 0} onChange={changeQty} />
              ))}
          </ul>
        </div>
      ))}

      {/* Stays on screen while the guest scrolls the menu. */}
      <div className="sticky bottom-3 flex flex-col gap-2 rounded-3xl bg-coral p-4 text-navy shadow-lift">
        {error && (
          <p role="alert" className="rounded-xl bg-surface px-3 py-2 text-center text-sm text-alert">
            {guestError(error, language)}
          </p>
        )}
        <div className="flex items-center justify-between">
          <span className="font-semibold">{t.order.total}</span>
          <span className="font-display text-2xl font-extrabold tabular-nums" aria-live="polite">
            {formatPrice(total)}
          </span>
        </div>
        <Button
          variant="navy"
          className="h-12 text-base"
          disabled={sending || (items.length === 0 && !hasOrder)}
          onClick={send}
        >
          {sendLabel}
        </Button>
        {hasOrder && (
          <Button variant="ghost" className="h-10 text-navy hover:bg-coral-tint" disabled={sending} onClick={() => setOpen(false)}>
            {t.order.keepCurrent}
          </Button>
        )}
      </div>
    </section>
  );
}

function MenuRow({
  item,
  qty,
  onChange,
}: {
  item: MenuItem;
  qty: number;
  onChange: (itemId: string, delta: number) => void;
}) {
  const { t } = useGuestLanguage();
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-foam p-4">
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-navy">{item.name}</p>
        <p className="text-sm text-muted-foreground">{item.description}</p>
        <p className="mt-0.5 text-sm font-semibold text-navy tabular-nums">{formatPrice(item.price)}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <StepButton label={t.order.removeOne(item.name)} disabled={qty === 0} onClick={() => onChange(item.id, -1)}>
          <Minus className="size-5" aria-hidden />
        </StepButton>
        <span className="w-8 text-center font-display text-xl font-bold text-navy tabular-nums" aria-label={t.order.quantity(qty, item.name)}>
          {qty}
        </span>
        <StepButton label={t.order.addOne(item.name)} disabled={qty >= MAX_ITEM_QTY} onClick={() => onChange(item.id, 1)}>
          <Plus className="size-5" aria-hidden />
        </StepButton>
      </div>
    </li>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-full bg-coral text-navy transition-[background-color,transform] duration-150 ease-out hover:bg-[color-mix(in_oklab,var(--coral),var(--navy)_10%)] active:scale-90 disabled:bg-sand-deep disabled:text-muted-foreground"
    >
      {children}
    </button>
  );
}

// Read-only list of an order's lines and total (confirmation card, READY and seated screens).
export function OrderLines({
  order,
  className,
  inverted = false,
}: {
  order: PreorderSummary;
  className?: string;
  inverted?: boolean;
}) {
  const { t } = useGuestLanguage();
  return (
    <div className={className}>
      <ul className="flex flex-col gap-1.5">
        {order.lines.map((line) => (
          <li key={line.itemId} className="flex justify-between gap-3">
            <span>
              <span className="tabular-nums">{line.qty}×</span> {line.name}
            </span>
            <span className="tabular-nums">{formatPrice(line.lineTotal)}</span>
          </li>
        ))}
      </ul>
      <div className={cn("mt-3 flex justify-between rounded-xl px-3 py-2 font-bold", inverted ? "bg-sea-darker" : "bg-foam text-navy")}>
        <span>{t.order.total}</span>
        <span className="tabular-nums">{formatPrice(order.total)}</span>
      </div>
    </div>
  );
}
