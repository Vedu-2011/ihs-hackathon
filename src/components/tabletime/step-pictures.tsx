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

export function WalkPicture() {
  return (
    <svg aria-hidden viewBox="0 0 96 96" className={tile}>
      <rect width={96} height={96} fill="#bfe3da" />
      {/* A path past two trees, from above. */}
      <path d="M-4 84C24 84 22 46 50 46S74 14 100 14" fill="none" stroke="#fffdfa" strokeWidth={20} />
      {[
        [22, 26],
        [76, 72],
      ].map(([x, y]) => (
        <g key={x}>
          <circle cx={x} cy={y + 3} r={15} fill="#0e5c4f" opacity={0.3} />
          <circle cx={x} cy={y} r={15} fill="#11705f" />
          <circle cx={x - 4} cy={y - 4} r={7} fill="#2bb39a" />
        </g>
      ))}
      <g transform="translate(48 46) rotate(-20)">
        <rect x={-6} y={-16} width={7} height={13} rx={3.5} fill="#0f2a44" />
        <rect x={1} y={3} width={7} height={13} rx={3.5} fill="#0f2a44" />
        <rect x={-8} y={-13} width={16} height={26} rx={8} fill="#ff6b4a" />
        <circle r={8.5} fill="#6b3f22" />
      </g>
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
