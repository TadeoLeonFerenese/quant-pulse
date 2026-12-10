import { AlertTriangle, Check, Info, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import type {
  InvestmentTrackingDraft,
  InvestmentTrackingEntry,
} from '@/application/stores/useInvestmentsStore';
import type { MarketAssetQuote } from '@/domain/investments/types';
import { evaluateCryptoTracking } from '@/domain/math/cryptoTracking';
import { Button } from '@/ui/atoms/Button';
import { getStockMeta, StockIcon } from '@/ui/atoms/StockIcon';
import { formatSignedRatioPct } from '@/ui/formatters/cryptoDisplay';
import {
  formatInvestmentAmount,
  formatInvestmentSignedAmount,
  INVESTMENT_KIND_META,
  resolveInvestmentCurrency,
} from '@/ui/formatters/investmentDisplay';
import { ModalDialog } from '@/ui/molecules/ModalDialog';

export interface InvestmentTrackingModalProps {
  readonly quote: MarketAssetQuote | null;
  readonly existingEntry: InvestmentTrackingEntry | null;
  readonly onSave: (draft: InvestmentTrackingDraft) => void;
  readonly onRemove?: (symbol: string) => void;
  readonly onClose: () => void;
}

interface InvestmentTrackingFormProps {
  readonly quote: MarketAssetQuote;
  readonly existingEntry: InvestmentTrackingEntry | null;
  readonly onSave: (draft: InvestmentTrackingDraft) => void;
  readonly onRemove?: (symbol: string) => void;
  readonly onClose: () => void;
}

function parseOptionalPositive(raw: string): {
  readonly value?: number;
  readonly invalid: boolean;
} {
  const normalized = raw.trim().replace(',', '.');
  if (normalized.length === 0) {
    return { invalid: false };
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { invalid: true };
  }
  return { value: parsed, invalid: false };
}

function InvestmentTrackingForm({
  quote,
  existingEntry,
  onSave,
  onRemove,
  onClose,
}: InvestmentTrackingFormProps) {
  const { symbol, kind } = quote;
  const currency = resolveInvestmentCurrency(symbol, kind);
  const currentPrice = Number.isFinite(quote.price) && quote.price > 0 ? quote.price : null;

  const [entryPriceRaw, setEntryPriceRaw] = useState(
    existingEntry?.entryPrice !== undefined ? String(existingEntry.entryPrice) : '',
  );
  const [quantityRaw, setQuantityRaw] = useState(
    existingEntry?.quantity !== undefined ? String(existingEntry.quantity) : '',
  );
  const [targetPriceRaw, setTargetPriceRaw] = useState(
    existingEntry?.targetPrice !== undefined ? String(existingEntry.targetPrice) : '',
  );
  const [stopLossRaw, setStopLossRaw] = useState(
    existingEntry?.stopLossPrice !== undefined ? String(existingEntry.stopLossPrice) : '',
  );
  const [noteRaw, setNoteRaw] = useState(existingEntry?.note ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const parsedEntry = parseOptionalPositive(entryPriceRaw);
  const parsedQty = parseOptionalPositive(quantityRaw);
  const parsedTarget = parseOptionalPositive(targetPriceRaw);
  const parsedStop = parseOptionalPositive(stopLossRaw);

  const previewMetrics =
    currentPrice !== null &&
    !parsedEntry.invalid &&
    !parsedQty.invalid &&
    !parsedTarget.invalid &&
    !parsedStop.invalid
      ? evaluateCryptoTracking(
          {
            symbol,
            ...(parsedEntry.value !== undefined ? { entryPrice: parsedEntry.value } : {}),
            ...(parsedQty.value !== undefined ? { quantity: parsedQty.value } : {}),
            ...(parsedTarget.value !== undefined ? { targetPrice: parsedTarget.value } : {}),
            ...(parsedStop.value !== undefined ? { stopLossPrice: parsedStop.value } : {}),
            updatedAtMs: 0,
          },
          currentPrice,
        )
      : null;

  const hasPreviewData =
    previewMetrics !== null &&
    (previewMetrics.pnlPct !== null ||
      previewMetrics.currentValueUsd !== null ||
      previewMetrics.distanceToTargetPct !== null ||
      previewMetrics.distanceToStopPct !== null);

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (parsedEntry.invalid) {
      setErrorMessage('El precio de entrada debe ser un número mayor a 0.');
      return;
    }
    if (parsedQty.invalid) {
      setErrorMessage('La cantidad debe ser un número mayor a 0.');
      return;
    }
    if (parsedTarget.invalid) {
      setErrorMessage('El precio objetivo debe ser un número mayor a 0.');
      return;
    }
    if (parsedStop.invalid) {
      setErrorMessage('El stop-loss debe ser un número mayor a 0.');
      return;
    }
    if (
      parsedStop.value !== undefined &&
      parsedTarget.value !== undefined &&
      parsedStop.value >= parsedTarget.value
    ) {
      setErrorMessage('El stop-loss tiene que ser menor que el precio objetivo.');
      return;
    }

    const trimmedNote = noteRaw.trim();
    onSave({
      symbol,
      ...(parsedEntry.value !== undefined ? { entryPrice: parsedEntry.value } : {}),
      ...(parsedQty.value !== undefined ? { quantity: parsedQty.value } : {}),
      ...(parsedTarget.value !== undefined ? { targetPrice: parsedTarget.value } : {}),
      ...(parsedStop.value !== undefined ? { stopLossPrice: parsedStop.value } : {}),
      ...(trimmedNote.length > 0 ? { note: trimmedNote } : {}),
    });
    onClose();
  };

  const inputClass =
    'h-10 w-full rounded-lg border border-slate-800 bg-slate-950/90 px-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <StockIcon symbol={symbol} kind={kind} size="md" />
          <div className="min-w-0">
            <span className="block font-mono text-sm font-bold text-slate-100">{symbol}</span>
            <span className="block text-[11px] text-slate-400">
              {INVESTMENT_KIND_META[kind].label} · BYMA ({currency})
            </span>
          </div>
        </div>
        <span className="font-mono text-base font-bold text-slate-100 tabular-nums">
          {currentPrice !== null ? formatInvestmentAmount(currentPrice, currency) : '--'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="inv-tracking-entry-price"
              className="text-[11px] font-medium text-slate-300"
            >
              Precio de entrada ({currency})
            </label>
            {currentPrice !== null ? (
              <button
                type="button"
                onClick={() => {
                  setEntryPriceRaw(String(currentPrice));
                  setErrorMessage(null);
                }}
                className="text-[10px] font-medium text-sky-400 transition-colors hover:text-sky-300"
              >
                Usar actual
              </button>
            ) : null}
          </div>
          <input
            id="inv-tracking-entry-price"
            type="text"
            inputMode="decimal"
            placeholder={currentPrice !== null ? String(currentPrice) : '0.00'}
            value={entryPriceRaw}
            onChange={(event) => {
              setEntryPriceRaw(event.target.value);
              setErrorMessage(null);
            }}
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="inv-tracking-quantity"
            className="block text-[11px] font-medium text-slate-300"
          >
            Cantidad ({symbol})
          </label>
          <input
            id="inv-tracking-quantity"
            type="text"
            inputMode="decimal"
            placeholder="Ej. 10"
            value={quantityRaw}
            onChange={(event) => {
              setQuantityRaw(event.target.value);
              setErrorMessage(null);
            }}
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="inv-tracking-target-price"
            className="block text-[11px] font-medium text-emerald-300"
          >
            Precio objetivo ({currency})
          </label>
          <input
            id="inv-tracking-target-price"
            type="text"
            inputMode="decimal"
            placeholder="Take-profit"
            value={targetPriceRaw}
            onChange={(event) => {
              setTargetPriceRaw(event.target.value);
              setErrorMessage(null);
            }}
            className={inputClass}
          />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="inv-tracking-stop-price"
            className="block text-[11px] font-medium text-rose-300"
          >
            Stop-loss ({currency})
          </label>
          <input
            id="inv-tracking-stop-price"
            type="text"
            inputMode="decimal"
            placeholder="Alerta a la baja"
            value={stopLossRaw}
            onChange={(event) => {
              setStopLossRaw(event.target.value);
              setErrorMessage(null);
            }}
            className={inputClass}
          />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="inv-tracking-note" className="block text-[11px] font-medium text-slate-300">
          Nota opcional
        </label>
        <input
          id="inv-tracking-note"
          type="text"
          maxLength={80}
          placeholder="Ej. Compra escalonada / largo plazo"
          value={noteRaw}
          onChange={(event) => {
            setNoteRaw(event.target.value);
          }}
          className="h-10 w-full rounded-lg border border-slate-800 bg-slate-950/90 px-3 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
        />
      </div>

      {hasPreviewData ? (
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 p-3 text-xs">
          {previewMetrics.currentValueUsd !== null ? (
            <div>
              <span className="block text-[10px] text-slate-500">Valor actual</span>
              <span className="font-mono font-semibold text-slate-100 tabular-nums">
                {formatInvestmentAmount(previewMetrics.currentValueUsd, currency)}
              </span>
            </div>
          ) : null}
          {previewMetrics.pnlPct !== null ? (
            <div>
              <span className="block text-[10px] text-slate-500">P&amp;L estimado</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  previewMetrics.pnlPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {previewMetrics.pnlUsd !== null
                  ? `${formatInvestmentSignedAmount(previewMetrics.pnlUsd, currency)} (${formatSignedRatioPct(previewMetrics.pnlPct)})`
                  : formatSignedRatioPct(previewMetrics.pnlPct)}
              </span>
            </div>
          ) : null}
          {previewMetrics.distanceToTargetPct !== null ? (
            <div>
              <span className="block text-[10px] text-slate-500">Hasta objetivo</span>
              <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                {previewMetrics.distanceToTargetPct <= 0
                  ? 'Alcanzado'
                  : formatSignedRatioPct(previewMetrics.distanceToTargetPct)}
              </span>
            </div>
          ) : null}
          {previewMetrics.distanceToStopPct !== null ? (
            <div>
              <span className="block text-[10px] text-slate-500">Margen sobre stop</span>
              <span className="font-mono font-semibold text-rose-300 tabular-nums">
                {previewMetrics.distanceToStopPct <= 0
                  ? 'Alcanzado'
                  : `-${(previewMetrics.distanceToStopPct * 100).toFixed(2)}%`}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {errorMessage !== null ? (
        <p
          role="alert"
          className="flex items-center gap-1.5 rounded-lg border border-rose-800/70 bg-rose-950/50 px-3 py-2 text-xs text-rose-300"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      ) : null}

      <div className="space-y-2 pt-1">
        <Button type="submit" variant="primary" size="md" fullWidth>
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Guardar seguimiento</span>
        </Button>
        {existingEntry !== null && onRemove !== undefined ? (
          <Button
            type="button"
            variant="ghost"
            size="md"
            fullWidth
            onClick={() => {
              onRemove(symbol);
              onClose();
            }}
          >
            <Trash2 className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span className="text-rose-300">Quitar de seguimiento</span>
          </Button>
        ) : null}
      </div>

      <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          Guardado únicamente en este dispositivo. Quant-Pulse no custodia tenencias ni ejecuta
          órdenes.
        </span>
      </p>
    </form>
  );
}

export function InvestmentTrackingModal({
  quote,
  existingEntry,
  onSave,
  onRemove,
  onClose,
}: InvestmentTrackingModalProps) {
  if (quote === null) {
    return null;
  }

  const meta = getStockMeta(quote.symbol, quote.kind);
  const hasDistinctName = meta.name.toUpperCase() !== quote.symbol.trim().toUpperCase();
  const title = hasDistinctName
    ? `Seguimiento · ${quote.symbol} (${meta.name})`
    : `Seguimiento · ${quote.symbol}`;
  const formKey = `${quote.kind}:${quote.symbol}:${String(existingEntry?.updatedAtMs ?? 'new')}`;

  return (
    <ModalDialog
      isOpen
      title={title}
      description="Cargá tu posición y/o alertas de precio. Todos los campos son opcionales."
      placement="sheet"
      onClose={onClose}
    >
      <InvestmentTrackingForm
        key={formKey}
        quote={quote}
        existingEntry={existingEntry}
        onSave={onSave}
        {...(onRemove !== undefined ? { onRemove } : {})}
        onClose={onClose}
      />
    </ModalDialog>
  );
}
