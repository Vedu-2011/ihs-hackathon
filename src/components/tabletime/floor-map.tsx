"use client";

import { GripVertical } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePointerDrag, type Point } from "@/hooks/use-pointer-drag";
import { roomRows, type FloorLayout, type Places } from "@/lib/floor";
import { tableOptionsFor, whyNotHere, type TableView } from "@/lib/tables";
import { cn } from "@/lib/utils";
import type { LineEntry } from "@/lib/wait";
import { DropDialog } from "./drop-dialog";
import { FloorEditor, type SaveRoomResult } from "./floor-editor";
import { describeTable, placeStyle, Room, TableFace } from "./floor-room";

// Host view of the room, live: every table where it really stands, with its state in color and
// words. Drag a party from the list onto a free table. Same thing without dragging: tap (or
// press Enter on) the party, then the table.
export function FloorMap({
  tables,
  parties,
  layout,
  fresh,
  busyPartyIds,
  onAction,
  onRefused,
  onSaveRoom,
  onMarkClean,
}: {
  tables: TableView[];
  parties: LineEntry[]; // everyone in line
  layout: FloorLayout;
  // Tables that just became free: highlighted for a few seconds.
  fresh: Set<string>;
  busyPartyIds: Set<string>;
  // The same Seat / Notify calls the buttons use. true = it went through.
  onAction: (partyId: string, action: "seat" | "notify", tableId: string) => Promise<boolean>;
  // Dropped where they can't sit: tell the host why.
  onRefused: (why: string) => void;
  onSaveRoom: (version: number, places: Places) => Promise<SaveRoomResult>;
  onMarkClean: (tableId: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null); // tapped, waiting for a table
  const [drag, setDrag] = useState<{ partyId: string; point: Point; over: string | null } | null>(null);
  const [asking, setAsking] = useState<{ partyId: string; tableId: string; name: string; sent: boolean } | null>(null);
  const [said, setSaid] = useState("");
  const [cleaning, setCleaning] = useState(false);
  const section = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Start clean if the host comes back to this page later (Next.js keeps hidden pages alive).
  useLayoutEffect(
    () => () => {
      setPickedId(null);
      setDrag(null);
      setAsking(null);
    },
    [],
  );

  // Looked up fresh on every render: a party that left or was seated elsewhere just drops out.
  const party = parties.find((p) => p.id === (drag?.partyId ?? pickedId));
  const askParty = parties.find((p) => p.id === asking?.partyId);
  const askTable = tables.find((t) => t.id === asking?.tableId);
  // They were seated elsewhere or left while the dialog was open: close it and say so.
  if (asking && !asking.sent && !(askParty && askTable)) {
    setAsking(null);
    setSaid(`${asking.name} can't be seated there anymore.`);
  }
  const dialogOpen = askParty !== undefined && askTable !== undefined;

  // Focus never gets lost when the thing that had it disappears.
  const rescueFocus = () => {
    if (!document.activeElement || document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!dialogOpen) return;
    return () => void requestAnimationFrame(rescueFocus);
  }, [dialogOpen]);

  const fits = party ? tables.filter((t) => whyNotHere(party, t, tables) === null).length : 0;

  // The first party no free table fits, and the smallest table being cleaned that would.
  const free = tables.filter((t) => t.status === "available" && !t.reservedFor);
  const nextClean = parties
    .filter((p) => p.status === "waiting" && !free.some((t) => t.seats >= p.size))
    .flatMap((p) => {
      const [table] = tables.filter((t) => t.status === "cleaning" && t.seats >= p.size).sort((a, b) => a.seats - b.seats);
      return table ? [{ party: p, table }] : [];
    })[0];

  async function finishCleaning(table: TableView) {
    setCleaning(true);
    await onMarkClean(table.id);
    setCleaning(false);
    requestAnimationFrame(rescueFocus);
  }

  async function run(who: LineEntry, action: "seat" | "notify", table: TableView) {
    setAsking((a) => (a?.partyId === who.id ? { ...a, sent: true } : a));
    const ok = await onAction(who.id, action, table.id);
    // Another party's dialog may be open by now: leave that one alone.
    setAsking((a) => (a?.partyId === who.id ? null : a));
    setSaid(ok ? (action === "seat" ? `${who.name} is seated at Table ${table.number}.` : `${who.name} was told Table ${table.number} is ready.`) : "");
    requestAnimationFrame(rescueFocus);
  }

  function dropOn(partyId: string, tableId: string) {
    setPickedId(null);
    const who = parties.find((p) => p.id === partyId);
    const table = tables.find((t) => t.id === tableId);
    if (!who || !table || busyPartyIds.has(partyId)) return;
    const why = whyNotHere(who, table, tables);
    if (why) onRefused(why);
    // Already told to come: they are here now, so sit them down. Otherwise ask which one it is.
    else if (who.status === "notified") void run(who, "seat", table);
    else setAsking({ partyId, tableId, name: who.name, sent: false });
  }

  const tableAt = ({ x, y }: Point) =>
    document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-table-id]")?.dataset.tableId ?? null;

  const { begin, justDragged } = usePointerDrag<string>({
    onMove: (partyId, point) => {
      setPickedId(null);
      setDrag({ partyId, point, over: tableAt(point) });
    },
    onDrop: (partyId, point) => {
      setDrag(null);
      const tableId = tableAt(point);
      if (tableId) dropOn(partyId, tableId);
    },
    onCancel: () => setDrag(null),
  });

  const partyButton = (id: string) => section.current?.querySelector<HTMLElement>(`[data-party-id="${CSS.escape(id)}"]`);

  function pick(who: LineEntry, byKeyboard: boolean) {
    if (pickedId === who.id) return setPickedId(null);
    setPickedId(who.id);
    if (!byKeyboard) return;
    // Straight to the best table, once it has become a button.
    const best = tableOptionsFor(who.size, who.id, tables).find((t) => !whyNotHere(who, t, tables));
    if (best) requestAnimationFrame(() => section.current?.querySelector<HTMLElement>(`[data-table-id="${best.id}"] button`)?.focus());
  }

  function unpick() {
    if (!pickedId) return;
    partyButton(pickedId)?.focus();
    setPickedId(null);
  }

  const hint = !party
    ? parties.length > 0
      ? "Drag a party by the dots onto a free table. Or tap the party, then the table."
      : "When guests join, drag them onto a free table."
    : fits === 0
      ? `No free table fits ${party.name}, party of ${party.size}, right now.`
      : `Where does ${party.name}, party of ${party.size}, sit?`;

  return (
    <section
      ref={section}
      aria-label="Tables"
      className="flex flex-col gap-3"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !asking) unpick();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 ref={heading} tabIndex={-1} className="text-2xl font-extrabold outline-none 2xl:text-4xl">
          {editing ? "Shape your room" : "Your room"}
        </h2>
        {!editing && tables.length > 0 && (
          <Button
            variant="secondary"
            className="h-11 px-4 text-base"
            onClick={() => {
              setPickedId(null);
              setSaid("");
              setEditing(true);
            }}
          >
            Edit room
          </Button>
        )}
      </div>

      {editing ? (
        <FloorEditor
          tables={tables}
          layout={layout}
          onSave={onSaveRoom}
          onClose={() => {
            setEditing(false);
            heading.current?.focus({ preventScroll: true });
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-5">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex min-h-11 items-center justify-between gap-2">
              <p role="status" className="text-base text-ink 2xl:text-lg">
                {said && !party ? said : hint}
              </p>
              {pickedId && party && (
                <Button variant="outline" className="h-11 px-4 text-base" onClick={unpick}>
                  Cancel
                </Button>
              )}
            </div>
            {nextClean && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sand-deep px-4 py-3">
                <p className="text-base text-navy 2xl:text-lg">
                  {free.length === 0 ? "Every table is taken." : `No free table fits ${nextClean.party.name}, party of ${nextClean.party.size}.`} Table{" "}
                  {nextClean.table.number} is being cleaned.
                </p>
                <Button variant="navy" className="h-11 px-4 text-base" disabled={cleaning} onClick={() => void finishCleaning(nextClean.table)}>
                  {cleaning ? "Saving…" : `Table ${nextClean.table.number} is clean`}
                </Button>
              </div>
            )}
            {/* Phone: a row you swipe sideways and drag down from. Desktop: a column you drag sideways from.
                The dots drag in every direction, because the browser never scrolls from them. */}
            <ul
              aria-label="Parties to seat"
              className="-mx-4 -my-2 flex gap-2 overflow-x-auto px-4 pt-3 pb-5 lg:max-h-[27rem] lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto"
            >
              {parties.map((p) => (
                <li key={p.id} className="shrink-0">
                  <button
                    type="button"
                    data-party-id={p.id}
                    aria-pressed={pickedId === p.id}
                    disabled={busyPartyIds.has(p.id)}
                    onPointerDown={(e) => begin(e, p.id)}
                    onClick={(e) => !justDragged() && pick(p, e.detail === 0)}
                    className={cn(
                      "flex min-h-13 w-full cursor-grab [touch-action:pan-x] items-stretch rounded-xl bg-surface pr-4 text-left text-navy shadow-soft transition-[background-color,color,opacity] duration-150 select-none [-webkit-touch-callout:none] disabled:opacity-50 lg:[touch-action:pan-y]",
                      pickedId === p.id && "bg-coral",
                      drag?.partyId === p.id && "opacity-40",
                    )}
                  >
                    <span aria-hidden className="flex w-10 shrink-0 touch-none items-center justify-center text-ink">
                      <GripVertical className="size-5" />
                    </span>
                    <span className="flex flex-col items-start justify-center py-1.5">
                      <PartyLabel party={p} tables={tables} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <Room rows={roomRows(tables, layout.places)} aria-label="Room">
            {tables.map((table) => {
              const why = party ? whyNotHere(party, table, tables) : null;
              const open = party !== undefined && why === null;
              const face = (
                <TableFace
                  table={table}
                  className={cn(
                    fresh.has(table.id) && "shadow-lift motion-safe:animate-preorder-glow",
                    open && "ring-4 ring-coral",
                    open && drag?.over === table.id && "bg-coral text-navy shadow-lift",
                  )}
                />
              );
              return (
                <li
                  key={table.id}
                  data-table-id={table.id}
                  className={cn("absolute transition-opacity duration-150", party && !open && "opacity-45")}
                  style={placeStyle(layout.places[table.id] ?? { x: 0, y: 0 }, table.seats)}
                >
                  {party ? (
                    <button
                      type="button"
                      aria-label={open ? `Put ${party.name} at ${describeTable(table)}` : `${describeTable(table)}. ${why}`}
                      aria-disabled={!open}
                      tabIndex={open ? 0 : -1}
                      className="block size-full rounded-2xl"
                      onClick={() => dropOn(party.id, table.id)}
                    >
                      {face}
                    </button>
                  ) : (
                    <>
                      <span className="sr-only">{describeTable(table)}</span>
                      {face}
                    </>
                  )}
                </li>
              );
            })}
          </Room>
        </div>
      )}

      {drag && party && (
        <div
          aria-hidden
          className="pointer-events-none fixed top-0 left-0 z-50 flex flex-col rounded-xl bg-navy px-4 py-1.5 text-surface shadow-lift"
          // Above the finger, so it doesn't hide the table.
          style={{ transform: `translate(${drag.point.x}px, ${drag.point.y}px) translate(-50%, -115%)` }}
        >
          <PartyLabel party={party} tables={tables} />
        </div>
      )}

      <DropDialog
        party={askParty}
        table={askTable}
        busy={asking !== null && busyPartyIds.has(asking.partyId)}
        onChoose={(action) => askParty && askTable && void run(askParty, action, askTable)}
        onCancel={() => {
          const id = asking?.partyId;
          setAsking(null);
          if (id) partyButton(id)?.focus({ preventScroll: true });
        }}
      />
    </section>
  );
}

function PartyLabel({ party, tables }: { party: LineEntry; tables: TableView[] }) {
  const told = tables.find((t) => t.id === party.tableId);
  return (
    <>
      <span className="block max-w-40 truncate font-display text-lg leading-tight font-bold 2xl:text-xl">{party.name}</span>
      <span className="block text-sm leading-tight 2xl:text-base">
        Party of {party.size}
        {told ? `, told Table ${told.number}` : party.status === "notified" ? ", notified" : ""}
      </span>
    </>
  );
}
