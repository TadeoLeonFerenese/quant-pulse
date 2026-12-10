import { ChartCandlestick, ChartLine } from 'lucide-react';
import { useId, useState, type PointerEvent } from 'react';
import type { InvestmentChartPeriod, OhlcCandle } from '@/domain/charts/types';
import { ChangePill } from '@/ui/atoms/ChangePill';
import {
  computePeriodChangePct,
  computePriceBounds,
  formatCompactAxisPrice,
  resolveHoveredCandleIndex,
} from '@/ui/formatters/chartGeometry';
import { formatCompactNumber } from '@/ui/formatters/cryptoDisplay';

export type InvestmentChartMode = 'area' | 'candlestick';

export interface AssetAreaChartProps {
  readonly candles: readonly OhlcCandle[];
  readonly period: InvestmentChartPeriod;
  readonly formatPrice: (price: number) => string;
  readonly mode?: InvestmentChartMode;
  readonly defaultMode?: InvestmentChartMode;
  readonly onSelectMode?: (mode: InvestmentChartMode) => void;
  readonly onSelectPeriod: (period: InvestmentChartPeriod) => void;
  readonly isLoading?: boolean;
  readonly emptyMessage?: string;
}

const PERIOD_OPTIONS: readonly InvestmentChartPeriod[] = ['1S', '1M', '3M', '6M', '1A'];

const VIEW_WIDTH = 360;
const VIEW_HEIGHT = 196;
const PLOT_LEFT = 8;
const PLOT_RIGHT = 294;
const PLOT_WIDTH = PLOT_RIGHT - PLOT_LEFT;
const PRICE_TOP = 12;
const PRICE_BOTTOM = 138;
const PRICE_HEIGHT = PRICE_BOTTOM - PRICE_TOP;
const VOL_TOP = 146;
const VOL_BOTTOM = 172;
const VOL_HEIGHT = VOL_BOTTOM - VOL_TOP;
const X_AXIS_Y = 188;

const BULL_COLOR = '#10b981';
const BEAR_COLOR = '#f43f5e';

export function AssetAreaChart({
  candles,
  period,
  formatPrice,
  mode: controlledMode,
  defaultMode = 'area',
  onSelectMode,
  onSelectPeriod,
  isLoading = false,
  emptyMessage = 'Sin historial disponible para este activo.',
}: AssetAreaChartProps) {
  const gradientId = useId();
  const [uncontrolledMode, setUncontrolledMode] = useState<InvestmentChartMode>(defaultMode);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const activeMode: InvestmentChartMode = controlledMode ?? uncontrolledMode;

  const handleSelectMode = (nextMode: InvestmentChartMode) => {
    setHoveredIndex(null);
    if (controlledMode === undefined) {
      setUncontrolledMode(nextMode);
    }
    onSelectMode?.(nextMode);
  };

  const modeToggle = (
    <div
      className="inline-flex shrink-0 items-center rounded-lg border border-slate-800 bg-slate-950/90 p-0.5"
      role="group"
      aria-label="Tipo de gráfico"
    >
      <button
        type="button"
        aria-pressed={activeMode === 'area'}
        onClick={() => {
          handleSelectMode('area');
        }}
        className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
          activeMode === 'area' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <ChartLine className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Línea</span>
      </button>
      <button
        type="button"
        aria-pressed={activeMode === 'candlestick'}
        onClick={() => {
          handleSelectMode('candlestick');
        }}
        className={`inline-flex h-8 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
          activeMode === 'candlestick'
            ? 'bg-sky-600 text-white'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        <ChartCandlestick className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Velas</span>
      </button>
    </div>
  );

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-1.5">
      <div
        className="flex min-w-0 flex-1 items-center gap-1"
        role="group"
        aria-label="Período del gráfico"
      >
        {PERIOD_OPTIONS.map((option) => {
          const active = option === period;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setHoveredIndex(null);
                onSelectPeriod(option);
              }}
              className={`inline-flex h-9 min-w-8 flex-1 items-center justify-center rounded-lg border px-1.5 font-mono text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                active
                  ? 'border-sky-500/60 bg-sky-600 text-white'
                  : 'border-slate-800 bg-slate-950/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>
      {modeToggle}
    </div>
  );

  if (isLoading) {
    return (
      <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
        {toolbar}
        <div className="flex h-44 items-center justify-center rounded-lg border border-slate-800/70 bg-slate-900/40">
          <p className="text-xs text-slate-400">Cargando historial de precios...</p>
        </div>
      </div>
    );
  }

  if (candles.length < 2) {
    return (
      <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
        <p className="rounded-lg border border-slate-800/70 bg-slate-900/40 p-3 text-xs text-slate-400">
          {emptyMessage}
        </p>
      </div>
    );
  }

  const bounds = computePriceBounds(candles);
  const periodChangePct = computePeriodChangePct(candles);
  const isPositive = periodChangePct === null || periodChangePct >= 0;
  const strokeColor = isPositive ? BULL_COLOR : BEAR_COLOR;

  let periodHigh = candles[0]?.high ?? 0;
  let periodLow = candles[0]?.low ?? 0;
  let maxVolume = 0;
  for (const candle of candles) {
    if (candle.high > periodHigh) periodHigh = candle.high;
    if (candle.low < periodLow) periodLow = candle.low;
    if (candle.volume !== null && candle.volume > maxVolume) maxVolume = candle.volume;
  }

  const mapY = (price: number): number =>
    PRICE_TOP + (1 - (price - bounds.min) / bounds.range) * PRICE_HEIGHT;

  const slotWidth = PLOT_WIDTH / candles.length;
  const candleBodyWidth = Math.max(1.5, Math.min(9, slotWidth * 0.68));
  const volBarWidth = Math.max(1.5, Math.min(8, slotWidth * 0.65));

  const points = candles.map((candle, idx) => {
    const x = PLOT_LEFT + (idx / (candles.length - 1)) * PLOT_WIDTH;
    const y = mapY(candle.close);
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), candle };
  });

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${String(pt.x)} ${String(pt.y)}`)
    .join(' ');
  const firstPt = points[0];
  const lastPt = points[points.length - 1];
  const areaPath =
    firstPt !== undefined && lastPt !== undefined
      ? `${linePath} L${String(lastPt.x)} ${String(PRICE_BOTTOM)} L${String(firstPt.x)} ${String(PRICE_BOTTOM)} Z`
      : '';

  const baselineY = firstPt !== undefined ? mapY(firstPt.candle.open) : PRICE_BOTTOM;
  const activeIdx =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < candles.length
      ? hoveredIndex
      : candles.length - 1;
  const activePoint = points[activeIdx];
  const activeCandle = candles[activeIdx];
  const lastCandle = candles[candles.length - 1];
  const midCandle = candles[Math.floor((candles.length - 1) / 2)];

  const activeIsBull = activeCandle !== undefined && activeCandle.close >= activeCandle.open;
  const lastIsBull = lastCandle !== undefined && lastCandle.close >= lastCandle.open;
  const lastTagColor =
    activeMode === 'candlestick' ? (lastIsBull ? BULL_COLOR : BEAR_COLOR) : strokeColor;
  const lastCloseY = lastCandle !== undefined ? mapY(lastCandle.close) : PRICE_BOTTOM;
  const activeX =
    activeMode === 'candlestick'
      ? PLOT_LEFT + (activeIdx + 0.5) * slotWidth
      : (activePoint?.x ?? PLOT_RIGHT);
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
      {toolbar}

      {activeCandle !== undefined ? (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-slate-300">
                {activeCandle.dateLabel}
              </span>
              <span className="font-mono font-bold text-slate-100 tabular-nums">
                {formatPrice(activeCandle.close)}
              </span>
              {hoveredIndex === null ? <ChangePill pct={periodChangePct} /> : null}
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums">
              <span className="text-slate-500">
                <span className="mr-1">Máx</span>
                <span className="font-semibold text-emerald-400">{formatPrice(periodHigh)}</span>
              </span>
              <span className="text-slate-500">
                <span className="mr-1">Mín</span>
                <span className="font-semibold text-rose-400">{formatPrice(periodLow)}</span>
              </span>
            </div>
          </div>

          {activeMode === 'candlestick' ? (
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
          ) : null}
        </div>
      ) : null}

      <svg
        viewBox={`0 0 ${String(VIEW_WIDTH)} ${String(VIEW_HEIGHT)}`}
        role="img"
        aria-label={
          activeMode === 'candlestick'
            ? `Gráfico de velas japonesas (${period})`
            : `Gráfico histórico de precio (${period})`
        }
        data-chart={activeMode}
        onPointerMove={handlePointerInspect}
        onPointerDown={handlePointerInspect}
        onPointerLeave={() => {
          setHoveredIndex(null);
        }}
        className="block h-auto w-full touch-pan-y select-none"
      >
        {activeMode === 'area' ? (
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>
        ) : null}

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

        {activeMode === 'area' ? (
          <g data-series="area">
            <line
              x1={PLOT_LEFT}
              y1={baselineY}
              x2={PLOT_RIGHT}
              y2={baselineY}
              stroke="#475569"
              strokeWidth="1"
              strokeDasharray="3 3"
            />

            {maxVolume > 0
              ? points.map((pt, idx) => {
                  const vol = pt.candle.volume;
                  if (vol === null || vol <= 0) return null;
                  const barH = Math.max(1, (vol / maxVolume) * VOL_HEIGHT);
                  const isBull = pt.candle.close >= pt.candle.open;
                  return (
                    <rect
                      key={`vol-${String(idx)}`}
                      x={pt.x - volBarWidth / 2}
                      y={VOL_BOTTOM - barH}
                      width={volBarWidth}
                      height={barH}
                      fill={isBull ? BULL_COLOR : BEAR_COLOR}
                      fillOpacity="0.25"
                    />
                  );
                })
              : null}

            <path d={areaPath} fill={`url(#${gradientId})`} />
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ) : (
          candles.map((candle, idx) => {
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
                    x={cx - candleBodyWidth / 2}
                    y={VOL_BOTTOM - volH}
                    width={candleBodyWidth}
                    height={volH}
                    fill={color}
                    fillOpacity="0.28"
                  />
                ) : null}
                <line x1={cx} y1={highY} x2={cx} y2={lowY} stroke={color} strokeWidth="1.2" />
                <rect
                  x={cx - candleBodyWidth / 2}
                  y={bodyTop}
                  width={candleBodyWidth}
                  height={bodyHeight}
                  rx="0.75"
                  fill={color}
                />
              </g>
            );
          })
        )}

        {lastCandle !== undefined ? (
          <g>
            {activeMode === 'candlestick' ? (
              <line
                x1={PLOT_LEFT}
                y1={lastCloseY}
                x2={PLOT_RIGHT}
                y2={lastCloseY}
                stroke={lastTagColor}
                strokeWidth="1"
                strokeDasharray="3 3"
                strokeOpacity="0.7"
              />
            ) : null}
            <rect
              x={PLOT_RIGHT + 4}
              y={Math.max(2, Math.min(PRICE_BOTTOM - 12, lastCloseY - 7))}
              width={VIEW_WIDTH - PLOT_RIGHT - 6}
              height="14"
              rx="3"
              fill={lastTagColor}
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
            {activeMode === 'area' ? (
              <circle
                cx={activeX}
                cy={activeCloseY}
                r="3.5"
                fill={strokeColor}
                stroke="#0f172a"
                strokeWidth="1.5"
              />
            ) : null}
          </g>
        ) : null}

        {firstPt !== undefined ? (
          <text
            x={PLOT_LEFT}
            y={X_AXIS_Y}
            textAnchor="start"
            fill="#64748b"
            fontSize="9"
            fontFamily="ui-monospace, monospace"
          >
            {firstPt.candle.dateLabel}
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
        {lastPt !== undefined ? (
          <text
            x={PLOT_RIGHT}
            y={X_AXIS_Y}
            textAnchor="end"
            fill="#64748b"
            fontSize="9"
            fontFamily="ui-monospace, monospace"
          >
            {lastPt.candle.dateLabel}
          </text>
        ) : null}
      </svg>

      {activeMode === 'area' && hoveredIndex !== null && activeCandle !== undefined ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 font-mono text-[10px] text-slate-400 tabular-nums">
          <span>Ap {formatPrice(activeCandle.open)}</span>
          <span>Máx {formatPrice(activeCandle.high)}</span>
          <span>Mín {formatPrice(activeCandle.low)}</span>
          <span>Cie {formatPrice(activeCandle.close)}</span>
          {activeCandle.volume !== null ? (
            <span>Vol {formatCompactNumber(activeCandle.volume)}</span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
