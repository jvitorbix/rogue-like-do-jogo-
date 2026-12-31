import { useEffect } from 'react';
import { Flame, Sparkles, X, Check } from 'lucide-react';
import { ALL_RUNE_IDS, RUNE_CATALOG } from '../hunter/hunterCore.js';
import type { RuneId, RuneState } from '../hunter/types';

interface RuneInventoryModalProps {
  runeState: RuneState;
  onEquipRune: (runeId: RuneId | null) => void;
  onClose: () => void;
}

export function RuneInventoryModal({ runeState, onEquipRune, onClose }: RuneInventoryModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040307]/82 backdrop-blur-sm p-4">
      <div className="w-full max-w-[540px] rounded-xl border border-[#c99630]/45 bg-[#100a18]/98 shadow-[0_20px_70px_rgba(0,0,0,0.85)] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#34233f] bg-[#160e21]">
          <div>
            <span className="font-mono-ui text-[10px] uppercase tracking-[0.2em] text-[#c99630]">
              Facão Gótico
            </span>
            <h3 className="font-display text-lg font-bold text-[#f7ecd7]">Runas da Lâmina</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#443152] bg-[#1d1429] p-1.5 text-[#c7b7d4] hover:border-[#c99630] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {ALL_RUNE_IDS.map((id) => {
            const rune = RUNE_CATALOG[id as RuneId];
            if (!rune) return null;
            const equipped = runeState.equippedMacheteRune === id;
            const Icon = id === 'ember_wave' ? Flame : Sparkles;

            return (
              <button
                key={id}
                type="button"
                onClick={() => onEquipRune(equipped ? null : (id as RuneId))}
                className={`w-full text-left rounded-lg border p-3.5 transition-all cursor-pointer ${
                  equipped
                    ? 'border-[#e5b85a] bg-[#24162b] shadow-[0_0_20px_rgba(201,150,48,0.16)]'
                    : 'border-[#33223e] bg-[#140d1d] hover:border-[#785930]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className="w-9 h-9 rounded-md flex items-center justify-center border shrink-0 mt-0.5"
                      style={{
                        borderColor: `${rune.accentHex}70`,
                        backgroundColor: `${rune.accentHex}18`,
                        color: rune.accentHex,
                      }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold text-[#f7ecd7]">
                          {rune.name}
                        </span>
                        <span className="font-mono-ui text-[10px] text-[#a998bc]">
                          {rune.subtitle}
                        </span>
                      </div>
                      <p className="font-sans-ui text-[12px] text-[#c2b5cf] mt-1 leading-relaxed">
                        {rune.description}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`shrink-0 flex items-center gap-1 rounded px-2 py-1 text-[10px] font-mono-ui border ${
                      equipped
                        ? 'border-[#f2ca63] bg-[#3a2818] text-[#ffe8a6]'
                        : 'border-[#3d2c4a] bg-[#1a1124] text-[#9b8dae]'
                    }`}
                  >
                    {equipped && <Check className="w-3 h-3" />}
                    {equipped ? 'Equipada' : 'Equipar'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-[#2e1f38] bg-[#130c1c] flex items-center justify-between text-[11px] font-sans-ui text-[#9c8db0]">
          <span>Atalho: [I] para abrir/fechar • Botão direito usa Fenda Espectral</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#c99630]/60 bg-[#2a1c17] px-3 py-1 text-[#ffe8a6] hover:bg-[#3d2820] cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
