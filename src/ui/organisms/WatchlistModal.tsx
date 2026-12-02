import { Plus, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { normalizeCryptoSymbol } from '@/domain/crypto/types';
import { Button } from '@/ui/atoms/Button';
import { CryptoIcon, getCryptoMeta } from '@/ui/atoms/CryptoIcon';
import { FormInput } from '@/ui/atoms/FormInput';
import { ModalDialog } from '@/ui/molecules/ModalDialog';

export interface WatchlistModalProps {
  readonly isOpen: boolean;
  readonly watchlist: readonly string[];
  readonly suggestions?: readonly string[];
  readonly title?: string;
  readonly description?: string;
  readonly inputLabel?: string;
  readonly placeholder?: string;
  readonly pairSuffix?: string;
  readonly onAddSymbol: (symbol: string) => void;
  readonly onRemoveSymbol: (symbol: string) => void;
  readonly onClose: () => void;
}

const VALID_SYMBOL_REGEX = /^[A-Z0-9]{2,12}$/;

export function WatchlistModal({
  isOpen,
  watchlist,
  suggestions = [],
  title = 'Gestionar Watchlist',
  description = 'Agregá o quitá activos de Binance (pares USDT).',
  inputLabel = 'Símbolo (ej. AVAX)',
  placeholder = 'AVAX',
  pairSuffix = '/USDT',
  onAddSymbol,
  onRemoveSymbol,
  onClose,
}: WatchlistModalProps) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = normalizeCryptoSymbol(draft);

    if (!VALID_SYMBOL_REGEX.test(normalized)) {
      setError('Ingresá un símbolo válido (2 a 12 letras/números, ej. AVAX).');
      return;
    }

    if (watchlist.includes(normalized)) {
      setError(`${normalized} ya está en la watchlist.`);
      return;
    }

    onAddSymbol(normalized);
    setDraft('');
    setError(null);
  };

  return (
    <ModalDialog isOpen={isOpen} title={title} description={description} onClose={onClose}>
      <div className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <FormInput
                id="watchlist-symbol-input"
                label={inputLabel}
                placeholder={placeholder}
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (error !== null) {
                    setError(null);
                  }
                }}
              />
            </div>
            <Button variant="success" size="md" type="submit">
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Agregar</span>
            </Button>
          </div>
          {error !== null ? <p className="text-xs text-rose-400">{error}</p> : null}
        </form>

        {(() => {
          const availableSuggestions = suggestions.filter((sym) => !watchlist.includes(sym));
          if (availableSuggestions.length === 0) return null;
          return (
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-slate-400">
                Populares (1 toque)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {availableSuggestions.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => {
                      onAddSymbol(sym);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-800 bg-slate-950/80 px-2.5 font-mono text-[11px] text-slate-300 transition-colors hover:border-emerald-500/50 hover:text-emerald-300"
                  >
                    <Plus className="h-3 w-3 text-slate-500" aria-hidden="true" />
                    <span>{sym}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

        <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
          {watchlist.map((symbol) => {
            const meta = getCryptoMeta(symbol);
            const hasDistinctName =
              pairSuffix === '/USDT' && meta.name.toUpperCase() !== symbol.toUpperCase();
            return (
              <div
                key={symbol}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {pairSuffix === '/USDT' ? <CryptoIcon symbol={symbol} size="sm" /> : null}
                  <div className="min-w-0">
                    <span className="block font-mono text-sm font-medium text-slate-100">
                      {symbol}
                      {pairSuffix}
                    </span>
                    {hasDistinctName ? (
                      <span className="block truncate text-[11px] text-slate-400">{meta.name}</span>
                    ) : null}
                  </div>
                </div>
                <Button
                  variant="danger"
                  size="sm"
                  aria-label={`Quitar ${symbol}`}
                  onClick={() => {
                    onRemoveSymbol(symbol);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Quitar</span>
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    </ModalDialog>
  );
}
