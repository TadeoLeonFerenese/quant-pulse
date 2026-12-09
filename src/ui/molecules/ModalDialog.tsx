import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from '@/ui/atoms/Button';

export interface ModalDialogProps {
  readonly isOpen: boolean;
  readonly title: string;
  readonly description?: string;
  readonly size?: 'md' | 'lg';
  /**
   * `center`: classic centered dialog.
   * `sheet`: bottom sheet on mobile (TradingView-style detail), centered again from `sm`.
   */
  readonly placement?: 'center' | 'sheet';
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function ModalDialog({
  isOpen,
  title,
  description,
  size = 'md',
  placement = 'center',
  onClose,
  children,
}: ModalDialogProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleMouseDown = (event: MouseEvent) => {
      const panel = panelRef.current;
      if (panel !== null && event.target instanceof Node && !panel.contains(event.target)) {
        onClose();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const isSheet = placement === 'sheet';
  const backdropClass = isSheet
    ? 'items-end justify-center p-0 sm:items-center sm:p-4'
    : 'items-center justify-center p-4';
  const panelShapeClass = isSheet
    ? 'max-h-[92dvh] rounded-t-2xl border-b-0 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-h-[88dvh] sm:rounded-xl sm:border-b sm:pb-6'
    : 'max-h-[88dvh] rounded-xl';

  return (
    <div
      data-testid="modal-backdrop"
      className={`fixed inset-0 z-50 flex bg-slate-950/80 ${backdropClass}`}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-placement={placement}
        className={`flex h-fit w-full flex-col border border-slate-800 bg-slate-900 p-4 shadow-2xl sm:p-6 ${panelShapeClass} ${
          size === 'lg' ? 'max-w-xl' : 'max-w-md'
        }`}
      >
        {isSheet ? (
          <span
            data-sheet-handle
            aria-hidden="true"
            className="mx-auto -mt-1 mb-3 block h-1 w-10 shrink-0 rounded-full bg-slate-700 sm:hidden"
          />
        ) : null}
        <div className="mb-3 flex shrink-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-slate-100">
              {title}
            </h2>
            {description !== undefined ? (
              <p className="mt-1 text-xs text-slate-400">{description}</p>
            ) : null}
          </div>
          <Button variant="ghost" size="icon" aria-label="Cerrar" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <div className="min-h-0 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
