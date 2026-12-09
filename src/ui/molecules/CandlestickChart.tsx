import { useState, type PointerEvent } from 'react';
import type { BinanceKlineInterval, OhlcCandle } from '@/domain/charts/types';
import {
  computePriceBounds,
  formatCompactAxisPrice,
  resolveHoveredCandleIndex,
} from '@/ui/formatters/chartGeometry';
import { formatCompactNumber } from '@/ui/formatters/cryptoDisplay';

export interface CandlestickChartProps {
  readonly candles: readonly OhlcCandle[];
  readonly interval: BinanceKlineInterval;
  readonly formatPrice: (price: number) => string;
  readonly onSelectInterval?: (interval: BinanceKlineInterval) => void;
  readonly isLoading?: boolean;
  readonly emptyMessage?: string;
}

const INTERVAL_OPTIONS: readonly { readonly id: BinanceKlineInterval; readonly label: string }[] = [
  { id: '1h', label: '1H' },
  { id: '4h', label: '4H' },
  { id: '1d', label: '1D' },
  { id: '1w', label: '1S' },
];

const VIEW_WIDTH = 360;
const VIEW_HEIGHT = 212;
const PLOT_LEFT = 8;
const PLOT_RIGHT = 294;
const PLOT_WIDTH = PLOT_RIGHT - PLOT_LEFT;
const PRICE_TOP = 12;
const PRICE_BOTTOM = 152;
const PRICE_HEIGHT = PRICE_BOTTOM - PRICE_TOP;
const VOL_TOP = 160;
const VOL_BOTTOM = 188;
const VOL_HEIGHT = VOL_BOTTOM - VOL_TOP;
const X_AXIS_Y = 204;

const BULL_COLOR = '#10b981';
const BEAR_COLOR = '#f43f5e';

export function CandlestickChart({
  candles,
  interval,
  formatPrice,
  onSelectInterval,
  isLoading = false,
  emptyMessage = 'Sin velas disponibles para esta temporalidad.',
}: CandlestickChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const intervalBar =
    onSelectInterval !== undefined ? (
      <div className="flex items-center gap-1" role="group" aria-label="Temporalidad de velas">
        {INTERVAL_OPTIONS.map((option) => {
          const active = option.id === interval;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setHoveredIndex(null);
                onSelectInterval(option.id);
              }}
              className={`inline-flex h-9 flex-1 items-center justify-center rounded-lg border px-2 font-mono text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                active
                  ? 'border-sky-500/60 bg-sky-600 text-white'
                  : 'border-slate-800 bg-slate-950/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    ) : null;

  if (isLoading) {
    return (
      <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
        {intervalBar}
        <div className="flex h-48 items-center justify-center rounded-lg border border-slate-800/70 bg-slate-900/40">
          <p className="text-xs text-slate-400">Cargando velas...</p>
        </div>
      </div>
    );
  }

  if (candles.length < 2) {
    return (
      <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
        {intervalBar}
        <p className="rounded-lg border border-slate-800/70 bg-slate-900/40 p-3 text-xs text-slate-400">
          {emptyMessage}
        </p>
      </div>
    );
  }

  const bounds = computePriceBounds(candles);
  let maxVolume = 0;
  for (const candle of candles) {
    if (candle.volume !== null && candle.volume > maxVolume) {
      maxVolume = candle.volume;
    }
  }

  const mapY = (price: number): number =>
    PRICE_TOP + (1 - (price - bounds.min) / bounds.range) * PRICE_HEIGHT;

  const slotWidth = PLOT_WIDTH / candles.length;
  const bodyWidth = Math.max(2, Math.min(10, slotWidth * 0.68));

  const activeIdx =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < candles.length
      ? hoveredIndex
      : candles.length - 1;
  const activeCandle = candles[activeIdx];
  const lastCandle = candles[candles.length - 1];
  const firstCandle = candles[0];
  const midCandle = candles[Math.floor((candles.length - 1) / 2)];

  const activeIsBull = activeCandle !== undefined && activeCandle.close >= activeCandle.open;
  const activeChangePct =
    activeCandle !== undefined && activeCandle.open > 0
      ? ((activeCandle.close - activeCandle.open) / activeCandle.open) * 100
      : null;

  const lastCloseY = lastCandle !== undefined ? mapY(lastCandle.close) : PRICE_BOTTOM;
  const lastIsBull = lastCandle !== undefined && lastCandle.close >= lastCandle.open;
  const lastColor = lastIsBull ? BULL_COLOR : BEAR_COLOR;

  const activeX = PLOT_LEFT + (activeIdx + 0.5) * slotWidth;
  const activeCloseY = activeCandle !== undefined ? mapY(activeCandle.close) : PRICE_BOTTOM;

  const handlePointerInspect = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const idx = resolveHoveredCandleIndex(
      event.clientX,
      rect.left,
      rect.width,
      PLOT_LEFT,
      PLOT_WIDTH,
      VIEW_WIDTH,
      candles.length,
    );
    setHoveredIndex(idx);
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
      {intervalBar}

      {activeCandle !== undefined ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-mono font-semibold text-slate-300">{activeCandle.dateLabel}</span>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              {activeChangePct !== null ? (
                <span
                  className={
                    activeIsBull ? 'font-semibold text-emerald-400' : 'font-semibold text-rose-400'
                  }
                >
                  {activeChangePct >= 0 ? '+' : ''}
                  {activeChangePct.toFixed(2)}%
                </span>
              ) : null}
              {activeCandle.volume !== null ? (
                <span className="text-slate-500">
                  Vol{' '}
                  <span className="text-slate-300">{formatCompactNumber(activeCandle.volume)}</span>
                </span>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 rounded-lg border border-slate-800/70 bg-slate-900/50 px-2 py-1.5 font-mono text-[10px] tabular-nums">
            <div>
              <span className="mr-1 text-slate-500">O</span>
              <span className="text-slate-200">{formatPrice(activeCandle.open)}</span>
            </div>
            <div>
              <span className="mr-1 text-slate-500">H</span>
              <span className="text-emerald-400">{formatPrice(activeCandle.high)}</span>
            </div>
            <div>
              <span className="mr-1 text-slate-500">L</span>
              <span className="text-rose-400">{formatPrice(activeCandle.low)}</span>
            </div>
            <div>
              <span className="mr-1 text-slate-500">C</span>
              <span
                className={
                  activeIsBull ? 'font-semibold text-emerald-300' : 'font-semibold text-rose-300'
                }
              >
                {formatPrice(activeCandle.close)}
              </span>
            </div>
          </div>
        </div>
      ) : null}

      <svg
        viewBox={`0 0 ${String(VIEW_WIDTH)} ${String(VIEW_HEIGHT)}`}
        role="img"
        aria-label={`Gráfico de velas japonesas (${interval.toUpperCase()})`}
        data-chart="candlestick"
        onPointerMove={handlePointerInspect}
        onPointerDown={handlePointerInspect}
        onPointerLeave={() => {
          setHoveredIndex(null);
        }}
        className="block h-auto w-full touch-pan-y select-none"
      >
        {bounds.ticks.map((tick, idx) => {
          const y = Number(mapY(tick).toFixed(2));
          return (
            <g key={idx}>
              <line
                x1={PLOT_LEFT}
                y1={y}
                x2={PLOT_RIGHT}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
                strokeDasharray="2 3"
              />
              <text
                x={VIEW_WIDTH - 4}
                y={y + 3}
                textAnchor="end"
                fill="#64748b"
                fontSize="9"
                fontFamily="ui-monospace, monospace"
              >
                {formatCompactAxisPrice(tick)}
              </text>
            </g>
          );
        })}

        {candles.map((candle, idx) => {
          const cx = PLOT_LEFT + (idx + 0.5) * slotWidth;
          const isBull = candle.close >= candle.open;
          const color = isBull ? BULL_COLOR : BEAR_COLOR;
          const highY = mapY(candle.high);
          const lowY = mapY(candle.low);
          const openY = mapY(candle.open);
          const closeY = mapY(candle.close);
          const bodyTop = Math.min(openY, closeY);
          const bodyHeight = Math.max(1.5, Math.abs(closeY - openY));

          const vol = candle.volume;
          const volH =
            maxVolume > 0 && vol !== null && vol > 0
              ? Math.max(1, (vol / maxVolume) * VOL_HEIGHT)
              : 0;

          return (
            <g
              key={`${String(candle.timestampMs)}-${String(idx)}`}
              data-candle-dir={isBull ? 'bull' : 'bear'}
            >
              {volH > 0 ? (
                <rect
                  x={cx - bodyWidth / 2}
                  y={VOL_BOTTOM - volH}
                  width={bodyWidth}
                  height={volH}
                  fill={color}
                  fillOpacity="0.28"
                />
              ) : null}
              <line x1={cx} y1={highY} x2={cx} y2={lowY} stroke={color} strokeWidth="1.2" />
              <rect
                x={cx - bodyWidth / 2}
                y={bodyTop}
                width={bodyWidth}
                height={bodyHeight}
                rx="0.75"
                fill={color}
              />
            </g>
          );
        })}

        {lastCandle !== undefined ? (
          <g>
            <line
              x1={PLOT_LEFT}
              y1={lastCloseY}
              x2={PLOT_RIGHT}
              y2={lastCloseY}
              stroke={lastColor}
              strokeWidth="1"
              strokeDasharray="3 3"
              strokeOpacity="0.7"
            />
            <rect
              x={PLOT_RIGHT + 4}
              y={Math.max(2, Math.min(PRICE_BOTTOM - 12, lastCloseY - 7))}
              width={VIEW_WIDTH - PLOT_RIGHT - 6}
              height="14"
              rx="3"
              fill={lastColor}
            />
            <text
              x={VIEW_WIDTH - 5}
              y={Math.max(12, Math.min(PRICE_BOTTOM - 2, lastCloseY + 3))}
              textAnchor="end"
              fill="#020617"
              fontSize="8.5"
              fontWeight="700"
              fontFamily="ui-monospace, monospace"
            >
              {formatCompactAxisPrice(lastCandle.close)}
            </text>
          </g>
        ) : null}

        {hoveredIndex !== null ? (
          <g data-crosshair="active">
            <line
              x1={activeX}
              y1={PRICE_TOP}
              x2={activeX}
              y2={VOL_BOTTOM}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <line
              x1={PLOT_LEFT}
              y1={activeCloseY}
              x2={PLOT_RIGHT}
              y2={activeCloseY}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          </g>
        ) : null}

        {firstCandle !== undefined ? (
          <text
            x={PLOT_LEFT}
            y={X_AXIS_Y}
            textAnchor="start"
            fill="#64748b"
            fontSize="9"
            fontFamily="ui-monospace, monospace"
          >
            {firstCandle.dateLabel}
          </text>
        ) : null}
        {midCandle !== undefined ? (
          <text
            x={PLOT_LEFT + PLOT_WIDTH / 2}
            y={X_AXIS_Y}
            textAnchor="middle"
            fill="#64748b"
            fontSize="9"
            fontFamily="ui-monospace, monospace"
          >
            {midCandle.dateLabel}
          </text>
        ) : null}
        {lastCandle !== undefined ? (
          <text
            x={PLOT_RIGHT}
            y={X_AXIS_Y}
            textAnchor="end"
            fill="#64748b"
            fontSize="9"
            fontFamily="ui-monospace, monospace"
          >
            {lastCandle.dateLabel}
          </text>
        ) : null}
      </svg>
    </div>
  );
}
