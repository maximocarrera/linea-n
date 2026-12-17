import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Skull, TrainFront, TreePalm, TreePine } from 'lucide-react';
import { track } from '../lib/analytics';
import { availableThemes, useTheme } from '../lib/theme';

const ICONS = { subte: TrainFront, navidad: TreePine, vice: TreePalm, doomsday: Skull };

/**
 * Un solo botón "Modo" que abre la lista de modos visuales (en vez de un botón por modo).
 * Se cierra con Escape, tocando afuera o al elegir. Queda guardado en este dispositivo.
 */
export default function ModeSelector() {
  const [theme, setTheme] = useTheme();
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const button = useRef(null);
  const listId = useId();
  const options = availableThemes();
  const current = options.find((t) => t.id === theme) ?? options[0];
  const Icon = ICONS[current.id];

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!wrap.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (id) => {
    setOpen(false);
    button.current?.focus();
    if (id === theme) return;
    setTheme(id);
    track('modo_visual', { modo: id });
  };

  return (
    <div ref={wrap} className="relative z-50">
      <button
        ref={button}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Modo visual: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
        className={`focus-ring flex min-h-12 items-center gap-2 border-2 bg-platform px-3 text-sm font-semibold transition-colors ${open ? 'border-chalk' : 'border-rail hover:border-mute'}`}
      >
        <Icon className="size-4 shrink-0 text-signal" aria-hidden />
        <span className="hidden text-mute sm:inline">Modo</span>
        <span className="hidden sm:inline">{current.label}</span>
        <ChevronDown className={`size-4 shrink-0 text-mute transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>

      {open && (
        <div
          id={listId}
          role="radiogroup"
          aria-label="Modo visual"
          className="absolute right-0 mt-2 w-60 animate-fade-in border-2 border-chalk bg-platform py-1 shadow-[6px_6px_0_0_#000]"
        >
          {options.map((t) => {
            const OptIcon = ICONS[t.id];
            const on = t.id === theme;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => choose(t.id)}
                className={`flex min-h-12 w-full items-center gap-3 border-l-4 px-4 text-left text-sm font-semibold transition-colors ${on ? 'border-signal bg-platform-2 text-chalk' : 'border-transparent text-mute hover:bg-platform-2 hover:text-chalk'}`}
              >
                <OptIcon className={`size-4 shrink-0 ${on ? 'text-signal' : ''}`} aria-hidden />
                <span className="flex-1">{t.label}</span>
                {on && <Check className="size-4 shrink-0 text-signal" aria-hidden />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
