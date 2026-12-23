"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { usePointerDrag, type Point } from "@/hooks/use-pointer-drag";
import {
  canPlace,
  defaultPlaces,
  GRID_COLS,
  MAX_ROWS,
  resolvePlaces,
  roomRows,
  samePlaces,
  stepPlace,
  tableSize,
  type Direction,
  type FloorLayout,
  type Place,
  type Places,
} from "@/lib/floor";
import type { TableView } from "@/lib/tables";
import { cn } from "@/lib/utils";
import { placeStyle, Room, TableFace } from "./floor-room";

// theirs = the version of the room someone else saved first (null when it failed for another reason).
export type SaveRoomResult = { ok: true } | { ok: false; error: string; theirs: number | null };

const SPARE_ROWS = 4; // empty floor below the last table, so the room can grow
const ARROWS: [Direction, typeof ArrowUp][] = [
  ["left", ArrowLeft],
  ["up", ArrowUp],
  ["down", ArrowDown],
  ["right", ArrowRight],
];
const KEYS: Record<string, Direction> = { ArrowLeft: "left", ArrowUp: "up", ArrowDown: "down", ArrowRight: "right" };

type Grab = { id: string; dx: number; dy: number }; // where inside the table it was grabbed
type Dragging = { id: string; left: number; top: number; target: Place; fits: boolean };

// Shape the room: drag tables, or tap one and use the arrows (or tap an empty spot), or move
// the focused table with the arrow keys. Nothing is saved until "Save room".
export function FloorEditor({
  tables,
  layout,
  onSave,
  onClose,
}: {
  tables: TableView[];
  // The newest saved room (keeps polling while this is open).
  layout: FloorLayout;
  onSave: (version: number, places: Places) => Promise<SaveRoomResult>;
  onClose: () => void;
}) {
  // The room this host started from. A save only goes through if nobody saved since.
  const [start] = useState(layout);
  const [draft, setDraft] = useState(layout.places);
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState<Dragging | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<{ text: string; theirs: number | null } | null>(null);
  const [said, setSaid] = useState("");
  const room = useRef<HTMLUListElement>(null);

  // The owner may add or remove tables while this is open.
  const places = resolvePlaces(tables, draft);
  const needed = Math.min(MAX_ROWS, roomRows(tables, places) + SPARE_ROWS);
  const [tallest, setTallest] = useState(needed);
  const rows = Math.max(tallest, needed); // never shrinks under the host's hand
  const chosen = tables.find((t) => t.id === selected);

  function move(table: TableView, place: Place) {
    setTallest(rows);
    setDraft({ ...places, [table.id]: place });
    setSaid(`Table ${table.number}: column ${place.x + 1}, row ${place.y + 1}`);
  }

  function step(table: TableView, direction: Direction) {
    setSelected(table.id);
    const place = stepPlace(table, direction, tables, places, rows);
    if (place) move(table, place);
    else setSaid(`Table ${table.number} can't go further ${direction}.`);
  }

  const cellSize = (rect: DOMRect) => ({ w: rect.width / GRID_COLS, h: rect.height / rows });

  // Where the dragged table is (pixels in the room) and the cell it would snap to.
  function locate(grab: Grab, point: Point): Dragging | null {
    const table = tables.find((t) => t.id === grab.id);
    const rect = room.current?.getBoundingClientRect();
    if (!table || !rect) return null;
    const cell = cellSize(rect);
    const { w, h } = tableSize(table.seats);
    const left = Math.min(Math.max(point.x - rect.left - grab.dx, 0), rect.width - w * cell.w);
    const top = Math.min(Math.max(point.y - rect.top - grab.dy, 0), rect.height - h * cell.h);
    const target = { x: Math.round(left / cell.w), y: Math.round(top / cell.h) };
    return { id: table.id, left, top, target, fits: canPlace(table, target, tables, places) };
  }

  const { begin, justDragged } = usePointerDrag<Grab>({
    onMove: (grab, point) => {
      setSelected(grab.id);
      setDragging(locate(grab, point));
    },
    onDrop: (grab, point) => {
      setDragging(null);
      const at = locate(grab, point);
      const table = tables.find((t) => t.id === grab.id);
      if (!at || !table) return;
      if (at.fits) move(table, at.target);
      else setSaid(`Another table is in the way. Table ${table.number} went back.`);
    },
    onCancel: () => setDragging(null),
  });

  // Tap an empty spot: the chosen table goes there, centered on the tap.
  function tapFloor(event: MouseEvent<HTMLUListElement>) {
    if (event.target !== event.currentTarget || !chosen || justDragged()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const cell = cellSize(rect);
    const { w, h } = tableSize(chosen.seats);
    const at = (px: number, size: number, max: number) => Math.min(Math.max(Math.round(px - size / 2), 0), max - size);
    const place = {
      x: at((event.clientX - rect.left) / cell.w, w, GRID_COLS),
      y: at((event.clientY - rect.top) / cell.h, h, rows),
    };
    if (canPlace(chosen, place, tables, places)) move(chosen, place);
    else setSaid(`Table ${chosen.number} doesn't fit there. Try a wider gap.`);
  }

  function pressKey(event: KeyboardEvent, table: TableView) {
    const direction = KEYS[event.key];
    if (!direction || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault(); // don't scroll the page
    step(table, direction);
  }

  async function save(version: number) {
    if (version === start.version && samePlaces(tables, places, start.places)) return onClose();
    setSaving(true);
    setProblem(null);
    const result = await onSave(version, places);
    setSaving(false);
    if (result.ok) onClose();
    else setProblem({ text: result.error, theirs: result.theirs });
  }

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="flex flex-col gap-3">
        <p className="text-base text-ink 2xl:text-lg">Drag tables to match your room. Or tap one, then tap an empty spot or use the arrows.</p>
        <div className="flex items-center gap-2" role="group" aria-label={chosen ? `Move Table ${chosen.number}` : "Move a table"}>
          {ARROWS.map(([direction, Icon]) => (
            <Button
              key={direction}
              variant="secondary"
              className="size-11"
              aria-label={chosen ? `Move Table ${chosen.number} ${direction}` : `Move ${direction}`}
              disabled={!chosen || saving}
              onClick={() => chosen && step(chosen, direction)}
            >
              <Icon aria-hidden className="size-5" />
            </Button>
          ))}
        </div>
        <p role="status" className="min-h-6 text-sm font-semibold text-navy 2xl:text-base">
          {said || (chosen ? `Table ${chosen.number} is picked.` : "")}
        </p>

        {problem && (
          <div role="alert" className="flex flex-col gap-2 rounded-2xl bg-alert-tint p-3 text-sm font-semibold text-alert">
            {problem.text}
            {problem.theirs !== null && (
              <div className="flex flex-wrap gap-2">
                <Button variant="navy" className="h-11 px-4" disabled={saving} onClick={() => problem.theirs !== null && save(problem.theirs)}>
                  Keep my room
                </Button>
                <Button variant="outline" className="h-11 bg-surface px-4" disabled={saving} onClick={onClose}>
                  Use their room
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button className="h-11 px-5 text-base" disabled={saving || (problem !== null && problem.theirs !== null)} onClick={() => save(start.version)}>
            {saving ? "Saving…" : "Save room"}
          </Button>
          <Button variant="outline" className="h-11 px-4 text-base" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="ghost"
            className="h-11 px-4 text-base"
            disabled={saving}
            onClick={() => {
              setTallest(rows);
              setDraft(defaultPlaces(tables));
              setSaid("Tables are back in tidy rows.");
            }}
          >
            Tidy rows
          </Button>
        </div>
      </div>

      <Room
        ref={room}
        rows={rows}
        aria-label="Room, editing"
        onClick={tapFloor}
        // Dots at every snap point.
        className="bg-[radial-gradient(circle,var(--sky)_1.5px,transparent_2px)] [background-position:calc(100%/-32)_calc(var(--cell)/-2)] [background-size:6.25%_var(--cell)]"
      >
        {dragging && (
          <li
            aria-hidden
            className={cn("pointer-events-none absolute p-0.5", !dragging.fits && "opacity-60")}
            style={placeStyle(dragging.target, tables.find((t) => t.id === dragging.id)?.seats ?? 2)}
          >
            <span className={cn("block h-full rounded-xl", dragging.fits ? "bg-sea" : "bg-alert")} />
          </li>
        )}
        {tables.map((table) => {
          const lifted = dragging?.id === table.id ? dragging : null;
          const place = places[table.id];
          return (
            <li
              key={table.id}
              data-table={table.number}
              className={cn("absolute", lifted && "pointer-events-none z-10 opacity-90")}
              style={{ ...placeStyle(place, table.seats), ...(lifted && { left: lifted.left, top: lifted.top }) }}
            >
              <button
                type="button"
                aria-label={`Table ${table.number}, ${table.seats} seats, column ${place.x + 1}, row ${place.y + 1}. Arrow keys move it.`}
                aria-pressed={selected === table.id}
                disabled={saving}
                className="block size-full cursor-grab touch-none rounded-2xl select-none [-webkit-touch-callout:none]"
                onPointerDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  begin(e, { id: table.id, dx: e.clientX - rect.left, dy: e.clientY - rect.top });
                }}
                onClick={() => {
                  if (justDragged()) return;
                  setSelected(table.id);
                  setSaid("");
                }}
                onKeyDown={(e) => pressKey(e, table)}
              >
                <TableFace
                  table={table}
                  plain
                  className={cn("shadow-soft", selected === table.id && "bg-navy text-surface", lifted && "shadow-lift")}
                />
              </button>
            </li>
          );
        })}
      </Room>
    </div>
  );
}
