// Three small pictures for "how it works", drawn like the room on the first screen. The words beside them say the same.
const tile = "size-20 shrink-0 rounded-2xl lg:size-24";

export function SignPicture() {
  return (
    <svg aria-hidden viewBox="0 0 96 96" className={tile}>
      <rect width={96} height={96} fill="#ff6b4a" />
      <rect x={24} y={17} width={48} height={66} rx={7} fill="#6d1f0c" opacity={0.35} />
      <rect x={24} y={13} width={48} height={66} rx={7} fill="#fffdfa" />
      {[
        [31, 21],
        [51, 21],
        [31, 41],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width={14} height={14} rx={2} fill="#0f2a44" />
          <rect x={x + 4} y={y + 4} width={6} height={6} fill="#fffdfa" />
        </g>
      ))}
      <path d="M51 41h5v5h-5zM60 41h5v5h-5zM55 46h5v5h-5zM51 51h5v4h-5zM60 50h5v5h-5z" fill="#0f2a44" />
      <rect x={31} y={63} width={34} height={7} rx={3.5} fill="#ff6b4a" />
    </svg>
  );
}

// The guest's phone, page open: their wait as a clock, and one seat per party with theirs in coral.
export function PhonePicture() {
  return (
    <svg aria-hidden viewBox="0 0 96 96" className={tile}>
      <rect width={96} height={96} fill="#bfe3da" />
      <rect x={26} y={12} width={44} height={78} rx={9} fill="#0e5c4f" opacity={0.3} />
      <rect x={26} y={8} width={44} height={78} rx={9} fill="#0f2a44" />
      <rect x={30} y={12} width={36} height={70} rx={6} fill="#fffdfa" />
      <circle cx={48} cy={36} r={14} fill="#11705f" />
      <path d="M48 28v8l6 4" fill="none" stroke="#fffdfa" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      {["#ff6b4a", "#0f2a44", "#0f2a44"].map((fill, i) => (
        <rect key={i} x={34 + i * 10} y={62} width={8} height={9} rx={2.5} fill={fill} />
      ))}
    </svg>
  );
}

export function TablePicture() {
  return (
    <svg aria-hidden viewBox="0 0 96 96" className={tile}>
      <rect width={96} height={96} fill="#ece2d3" />
      {[30, 54].map((x) => (
        <g key={x} fill="#0e5c4f">
          <rect x={x - 1} y={14} width={14} height={14} rx={4} />
          <rect x={x - 1} y={68} width={14} height={14} rx={4} />
        </g>
      ))}
      <rect x={16} y={30} width={64} height={40} rx={10} fill="#0f2a44" opacity={0.25} />
      <rect x={16} y={27} width={64} height={40} rx={10} fill="#11705f" />
      <path d="M36 47l8 8 16-17" fill="none" stroke="#fffdfa" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
