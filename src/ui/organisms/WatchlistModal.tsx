import { Plus, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { normalizeCryptoSymbol } from '@/domain/crypto/types';
import { Button } from '@/ui/atoms/Button';
import { FormInput } from '@/ui/atoms/FormInput';
import { ModalDialog } from '@/ui/molecules/ModalDialog';

export interface WatchlistModalProps {
  readonly isOpen: boolean;
  readonly watchlist: readonly string[];
  readonly onAddSymbol: (symbol: string) => void;
  readonly onRemoveSymbol: (symbol: string) => void;
  readonly onClose: () => void;
}

const VALID_SYMBOL_REGEX = /^[A-Z0-9]{2,12}$/;

export function WatchlistModal({
  isOpen,
  watchlist,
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
    <ModalDialog
      isOpen={isOpen}
      title="Gestionar Watchlist"
      description="Agregá o quitá activos de Binance (pares USDT)."
      onClose={onClose}
    >
      <div className="space-y-4">
        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <FormInput
                id="watchlist-symbol-input"
                label="Símbolo (ej. AVAX)"
                placeholder="AVAX"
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

        <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
          {watchlist.map((symbol) => (
            <div
              key={symbol}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2"
            >
              <span className="font-mono text-sm font-medium text-slate-100">{symbol}/USDT</span>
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
          ))}
        </div>
      </div>
    </ModalDialog>
  );
}
