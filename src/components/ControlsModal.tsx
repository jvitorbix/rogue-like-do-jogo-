import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ControlsModalProps {
  onClose: () => void;
}

const CONTROL_ROWS: Array<{ keys: string; desc: string }> = [
  { keys: 'A / D  ou  ← / →', desc: 'Correr e andar recuando mirando' },
  { keys: 'W  ou  ↑', desc: 'Pular (segure para salto alto, duplo no ar)' },
  { keys: 'S + W  ou  2× S', desc: 'Descer através de plataformas e escadas' },
  { keys: 'Shift  ou  L', desc: 'Esquiva rápida (Dash) com rastros' },
  { keys: 'Clique Esq.  /  J / Z', desc: 'Atirar com a arma equipada' },
  { keys: 'E  /  K / X', desc: 'Combo do Facão Gótico (11 golpes no chão e ar)' },
  { keys: 'Clique Dir. (Segurar)', desc: 'Mirar e lançar Fenda Espectral (teleporte)' },
  { keys: '1 / 2 / 3  /  Q / Roda', desc: 'Trocar entre Escopeta, Besta Auto e Canhão' },
  { keys: 'R', desc: 'Recarregar arma atual' },
  { keys: 'I', desc: 'Abrir Runas da Lâmina' },
  { keys: 'ESC  ou  P', desc: 'Pausar / Menu da Torre' },
];

export function ControlsModal({ onClose }: ControlsModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040307]/82 backdrop-blur-sm p-4">
      <div className="w-full max-w-[480px] rounded-xl border border-[#c99630]/45 bg-[#100a18]/98 shadow-[0_20px_70px_rgba(0,0,0,0.85)] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#34233f] bg-[#160e21]">
          <div>
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-[#c99630]">
              Guia
            </span>
            <h3 className="font-display text-lg font-bold text-[#f7ecd7]">Controles</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#443152] bg-[#1d1429] p-1.5 text-[#c7b7d4] hover:border-[#c99630] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 divide-y divide-[#291c34]">
          {CONTROL_ROWS.map((row) => (
            <div key={row.keys} className="flex items-center justify-between gap-3 py-2 text-xs">
              <span className="font-mono-ui text-[11px] text-[#f2ca63] bg-[#1b1224] border border-[#3c2a47] rounded px-2 py-0.5 shrink-0">
                {row.keys}
              </span>
              <span className="font-sans-ui text-[#d4c8e0] text-right">{row.desc}</span>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 border-t border-[#2e1f38] bg-[#130c1c] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#c99630]/60 bg-[#2a1c17] px-3.5 py-1.5 text-xs font-sans-ui text-[#ffe8a6] hover:bg-[#3d2820] cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
}
