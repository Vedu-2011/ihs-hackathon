import { cn } from "@/lib/utils";

// The first screen's picture: White Crab's dining room from above, with tables 1 to 10 of the host map.
// Everyone is eating. Table 6 gets up and leaves, the table turns green, and the phone beside it says so. Once.

const HAIR = ["#2b1d16", "#6b3f24", "#1c1a22", "#c9a26b", "#8a8f98", "#4a2a1a"];
const SHIRT = ["#fffdfa", "#c9d6e3", "#2bb39a", "#ffd9a8", "#5d7ea3", "#f3b9a8"];
const FOOD = ["#ff9a4d", "#7fb069", "#e8c15a", "#d9573a"];

type Spot = { n: number; x: number; y: number; seats: number };
const TABLES: Spot[] = [
  { n: 1, x: 96, y: 52, seats: 2 },
  { n: 2, x: 306, y: 52, seats: 2 },
  { n: 3, x: 790, y: 52, seats: 2 },
  { n: 4, x: 1000, y: 52, seats: 2 },
  { n: 5, x: 226, y: 300, seats: 4 },
  { n: 6, x: 548, y: 300, seats: 4 },
  { n: 7, x: 850, y: 300, seats: 4 },
  { n: 8, x: 84, y: 548, seats: 4 },
  { n: 9, x: 420, y: 548, seats: 6 },
  { n: 10, x: 780, y: 548, seats: 6 },
];
const H = 112;
const widthOf = (seats: number) => (seats <= 2 ? 128 : seats <= 4 ? 204 : 296);

// Seat centers, measured from the middle of the table. side: -1 = above it, 1 = below it.
function seatsOf({ seats }: Spot) {
  const each = seats / 2;
  const w = widthOf(seats);
  return [-1, 1].flatMap((side) =>
    Array.from({ length: each }, (_, i) => ({ side, x: each === 1 ? 0 : -w / 2 + (w / each) * (i + 0.5) })),
  );
}

function Chair({ x, side, free }: { x: number; side: number; free?: boolean }) {
  return <rect x={x - 32} y={side * 84 - 24} width={64} height={48} rx={16} fill={free ? "#0e5c4f" : "#a8371b"} />;
}

function Guest({ x, side, i }: { x: number; side: number; i: number }) {
  return (
    <g transform={`translate(${x} ${side * 80})`}>
      <ellipse cx={0} cy={4} rx={37} ry={21} fill="#6d1f0c" opacity={0.28} />
      <ellipse cx={0} cy={0} rx={35} ry={19} fill={SHIRT[i % SHIRT.length]} />
      <circle cx={0} cy={-side * 5} r={17} fill={HAIR[(i * 5 + 1) % HAIR.length]} />
      <circle cx={-5} cy={-side * 5 - 5} r={7} fill="#fff" opacity={0.1} />
    </g>
  );
}

function Plate({ x, side, i, clean }: { x: number; side: number; i: number; clean?: boolean }) {
  const y = side * 31;
  return (
    <g>
      <circle cx={x} cy={y + 2} r={20} fill="#000" opacity={0.25} />
      <circle cx={x} cy={y} r={20} fill="#fffdfa" />
      <circle cx={x} cy={y} r={13.5} fill="#ece2d3" />
      {!clean && (
        <>
          <circle cx={x - 3} cy={y + 1} r={8} fill={FOOD[i % FOOD.length]} />
          <circle cx={x + 6} cy={y - 4} r={4.5} fill={FOOD[(i + 1) % FOOD.length]} />
        </>
      )}
      <circle cx={x + 31} cy={y - side * 4} r={7} fill="#c9d6e3" opacity={0.9} />
    </g>
  );
}

function Top({ spot, free }: { spot: Spot; free?: boolean }) {
  const w = widthOf(spot.seats);
  return (
    <>
      <rect x={-w / 2} y={-H / 2 + 12} width={w} height={H} rx={24} fill="#6d1f0c" opacity={0.35} />
      <rect x={-w / 2} y={-H / 2} width={w} height={H} rx={24} fill={free ? "#11705f" : "#0f2a44"} />
      <rect x={-w / 2 + 5} y={-H / 2 + 4} width={w - 10} height={H / 2} rx={20} fill="#fff" opacity={0.06} />
    </>
  );
}

// The number stands between the plates, wherever there is room for it. 2 and 9 stand to the right, so a phone does not cut them.
function Number({ n, seats }: Spot) {
  const x = seats === 4 ? 0 : n === 2 || n === 9 ? 43 : -43;
  return (
    <text textAnchor="middle" x={x} y={13} className="fill-surface font-display text-[38px] font-extrabold">
      {n}
    </text>
  );
}

function Eating({ spot }: { spot: Spot }) {
  return seatsOf(spot).map((s, i) => <Guest key={i} {...s} i={i + spot.n * 3} />);
}

function Table({ spot }: { spot: Spot }) {
  const seats = seatsOf(spot);
  return (
    <>
      {seats.map((s, i) => (
        <Chair key={i} {...s} />
      ))}
      <Eating spot={spot} />
      <Top spot={spot} />
      {seats.map((s, i) => (
        <Plate key={i} {...s} i={i + spot.n} />
      ))}
      <Number {...spot} />
    </>
  );
}

function Plant({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cy={8} r={r} fill="#6d1f0c" opacity={0.3} />
      {Array.from({ length: 9 }, (_, i) => (
        <ellipse key={i} cy={-r * 0.6} rx={r * 0.24} ry={r * 0.55} fill={i % 2 ? "#11705f" : "#1b8a75"} transform={`rotate(${i * 40})`} />
      ))}
      <circle r={r * 0.2} fill="#0e5c4f" />
    </g>
  );
}

export function HomeRoom({ className }: { className?: string }) {
  const six = TABLES[5];
  return (
    <svg aria-hidden viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" className={cn("block select-none", className)}>
      <defs>
        <linearGradient id="room-floor" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#f2583a" />
          <stop offset="0.55" stopColor="#ff6b4a" />
          <stop offset="1" stopColor="#ff9a7c" />
        </linearGradient>
        <linearGradient id="room-sun" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe8c9" stopOpacity="0.5" />
          <stop offset="1" stopColor="#ffe8c9" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={1200} height={600} fill="url(#room-floor)" />
      {/* Floor boards, then the evening sun through three windows. */}
      {Array.from({ length: 10 }, (_, i) => (
        <rect key={i} y={i * 60} width={1200} height={30} fill="#7a2410" opacity={0.045} />
      ))}
      {[380, 610, 840].map((x) => (
        <path key={x} d={`M${x} 0h150l-300 600h-150z`} fill="url(#room-sun)" />
      ))}
      <Plant x={600} y={40} r={46} />

      {TABLES.filter((t) => t !== six).map((t) => (
        <g key={t.n} transform={`translate(${t.x} ${t.y})`}>
          <Table spot={t} />
        </g>
      ))}

      <g transform={`translate(${six.x} ${six.y})`}>
        <g className="animate-turn-in [animation-delay:1.1s]">
          <rect x={-134} y={-122} width={268} height={244} rx={48} fill="#fffdfa" opacity={0.3} />
          {seatsOf(six).map((s, i) => (
            <Chair key={i} {...s} free />
          ))}
          <Top spot={six} free />
          {seatsOf(six).map((s, i) => (
            <Plate key={i} {...s} i={i} clean />
          ))}
          <Number {...six} />
        </g>
        <g className="animate-turn-out opacity-0 [animation-delay:1s]">
          <Table spot={six} />
        </g>
        <g className="animate-turn-in [animation-delay:1.4s]">
          <rect x={-176} y={-200} width={352} height={68} rx={20} fill="#6d1f0c" opacity={0.3} />
          <rect x={-176} y={-212} width={352} height={68} rx={20} fill="#fffdfa" />
          <path d="M-18 -146h36l-18 24z" fill="#fffdfa" />
          <text textAnchor="middle" y={-167} className="fill-sea-darker font-sans text-[31px] font-bold">
            Table 6 just came free
          </text>
        </g>
      </g>
    </svg>
  );
}
