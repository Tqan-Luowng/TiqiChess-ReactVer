import type { UserArrow } from '../../hooks/useBoardPointer.ts';
import { fileOf, rankOf } from '../../shared/chess/index.ts';

export interface EngineArrow {
  from: number;
  to: number;
  color: string;
  dashed?: boolean;
}

interface BoardAnnotationsOverlayProps {
  flipped: boolean;
  engineArrows: readonly EngineArrow[];
  userArrows: readonly UserArrow[];
}

function squareCenterPercent(sq: number, flipped: boolean): { x: number; y: number } {
  const file = fileOf(sq);
  const rank = rankOf(sq);
  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

function ArrowLine({
  from,
  to,
  color,
  dashed,
  flipped,
}: {
  from: number;
  to: number;
  color: string;
  dashed?: boolean;
  flipped: boolean;
}) {
  const a = squareCenterPercent(from, flipped);
  const b = squareCenterPercent(to, flipped);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;

  const ux = dx / len;
  const uy = dy / len;
  const startX = a.x + ux * 14;
  const startY = a.y + uy * 14;
  const tipX = b.x - ux * 10;
  const tipY = b.y - uy * 10;
  const shaftEndX = tipX - ux * 20;
  const shaftEndY = tipY - uy * 20;
  const px = -uy;
  const py = ux;
  const headBase = 16;

  const points = `${tipX},${tipY} ${shaftEndX + px * headBase},${shaftEndY + py * headBase} ${
    shaftEndX - px * headBase
  },${shaftEndY - py * headBase}`;

  return (
    <g opacity={0.88}>
      <line
        x1={startX}
        y1={startY}
        x2={shaftEndX}
        y2={shaftEndY}
        stroke={color}
        strokeWidth={13}
        strokeLinecap="round"
        strokeDasharray={dashed ? '20 14' : undefined}
      />
      <polygon points={points} fill={color} />
    </g>
  );
}

export function BoardAnnotationsOverlay({
  flipped,
  engineArrows,
  userArrows,
}: BoardAnnotationsOverlayProps) {
  if (engineArrows.length === 0 && userArrows.length === 0) return null;

  return (
    <svg
      viewBox="0 0 800 800"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      aria-hidden="true"
    >
      {engineArrows.map((arr, idx) => (
        <ArrowLine
          key={`eng-${idx}-${arr.from}-${arr.to}`}
          from={arr.from}
          to={arr.to}
          color={arr.color}
          dashed={arr.dashed}
          flipped={flipped}
        />
      ))}
      {userArrows.map((arr, idx) => (
        <ArrowLine
          key={`usr-${idx}-${arr.from}-${arr.to}`}
          from={arr.from}
          to={arr.to}
          color={arr.color}
          flipped={flipped}
        />
      ))}
    </svg>
  );
}
