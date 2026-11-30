import { useId } from 'react';

export type SparklineTrend = 'up' | 'down' | 'flat';

export interface MiniSparklineProps {
  readonly values: readonly number[];
  readonly trend?: SparklineTrend;
  readonly width?: number;
  readonly height?: number;
}

const MAX_POINTS = 24;

const TREND_COLORS: Readonly<Record<SparklineTrend, string>> = {
  up: '#34d399',
  down: '#fb7185',
  flat: '#94a3b8',
};

export function MiniSparkline({ values, trend, width = 72, height = 24 }: MiniSparklineProps) {
  const gradientId = useId();
  const cleanValues = values.filter((value) => Number.isFinite(value)).slice(-MAX_POINTS);

  if (cleanValues.length < 2) {
    return null;
  }

  const first = cleanValues[0] ?? 0;
  const last = cleanValues[cleanValues.length - 1] ?? first;
  const resolvedTrend: SparklineTrend =
    trend ?? (last > first ? 'up' : last < first ? 'down' : 'flat');
  const strokeColor = TREND_COLORS[resolvedTrend];

  let min = first;
  let max = first;
  for (const val of cleanValues) {
    if (val < min) min = val;
    if (val > max) max = val;
  }

  const padX = 2;
  const padY = 3;
  const innerWidth = Math.max(1, width - padX * 2);
  const innerHeight = Math.max(1, height - padY * 2);
  const range = max - min;

  const coords = cleanValues.map((val, index) => {
    const x = padX + (index / (cleanValues.length - 1)) * innerWidth;
    const normalizedY = range > 1e-12 ? (val - min) / range : 0.5;
    const y = padY + (1 - normalizedY) * innerHeight;
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${String(pt.x)} ${String(pt.y)}`)
    .join(' ');
  const lastPoint = coords[coords.length - 1] ?? { x: width - padX, y: height / 2 };
  const firstPoint = coords[0] ?? { x: padX, y: height / 2 };
  const areaPath = `${linePath} L${String(lastPoint.x)} ${String(height)} L${String(firstPoint.x)} ${String(height)} Z`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      fill="none"
      aria-hidden="true"
      data-sparkline={resolvedTrend}
      className="shrink-0 overflow-visible"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path
        d={linePath}
        stroke={strokeColor}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastPoint.x} cy={lastPoint.y} r="2" fill={strokeColor} />
    </svg>
  );
}
