import { TreePalm } from 'lucide-react';
import { useTheme } from '../lib/theme';

/** Layout base: pared de azulejos + línea amarilla del andén + safe areas de iOS. */
export default function Station({ children, wide = false }) {
  const [theme] = useTheme();
  return (
    <div className="tile-wall relative min-h-dvh overflow-x-hidden">
      {/* Decorado del Modo Vice City (sol a rayas, palmeras, scanlines). Con el tema normal, display:none. */}
      <div aria-hidden className="vice-only pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="vice-sun" />
        <TreePalm className="vice-palm left-[-6vmin]" strokeWidth={1.2} />
        <TreePalm className="vice-palm right-[-6vmin] -scale-x-100" strokeWidth={1.2} />
      </div>
      {theme === 'navidad' && <ChristmasDecor />}
      {theme === 'doomsday' && <DoomsdayDecor />}
      <div className={`safe-pad relative z-10 mx-auto flex min-h-dvh w-full flex-col gap-5 ${wide ? 'max-w-6xl sm:px-8' : 'max-w-xl'}`}>{children}</div>
      <div aria-hidden className="safety-strip pointer-events-none fixed inset-x-0 bottom-0 z-0 h-1.5 opacity-80" />
      <div aria-hidden className="vice-only vice-scanlines pointer-events-none fixed inset-0 z-20" />
    </div>
  );
}

// Copos fijos (no al azar: mismo dibujo en cada carga). left %, tamaño px, duración s, demora s.
const FLAKES = [
  [3, 4, 14, 0], [9, 3, 18, 6], [15, 5, 16, 2], [22, 3, 20, 9], [28, 4, 15, 4], [34, 6, 19, 11],
  [41, 3, 17, 1], [47, 4, 21, 7], [53, 5, 16, 3], [59, 3, 18, 12], [65, 4, 15, 5], [71, 6, 20, 8],
  [77, 3, 17, 0], [83, 5, 19, 10], [89, 4, 16, 6], [95, 3, 18, 2], [12, 3, 22, 14], [38, 4, 23, 15],
  [62, 3, 21, 13], [86, 4, 24, 16],
];

/** Navidad: guirnalda de luces arriba y nieve suave (solo transform/opacity; sin nieve con "reducir movimiento"). */
function ChristmasDecor() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="xmas-garland">
        <div className="xmas-bulbs xmas-bulbs-a" />
        <div className="xmas-bulbs xmas-bulbs-b" />
      </div>
      <div className="xmas-snow">
        {FLAKES.map(([left, size, dur, delay], i) => (
          <span
            key={i}
            className="xmas-flake"
            style={{ left: `${left}%`, width: size, height: size, animationDuration: `${dur}s`, animationDelay: `-${delay}s` }}
          />
        ))}
      </div>
    </div>
  );
}

// Brasas que suben: left %, tamaño px, duración s, demora s; las impares en verde, las pares en naranja.
const EMBERS = [
  [6, 3, 11, 0], [14, 2, 14, 5], [23, 4, 12, 2], [31, 2, 15, 8], [44, 3, 13, 3], [52, 2, 16, 10],
  [61, 4, 12, 1], [69, 2, 14, 7], [77, 3, 11, 4], [85, 2, 15, 9], [92, 4, 13, 6], [38, 2, 17, 12],
];

/**
 * Doomsday: acero oscuro remachado, un sello de runas verde que gira lento detrás de todo,
 * resplandor esmeralda y brasas que suben. Formas propias (sin máscaras, logos ni personajes).
 */
function DoomsdayDecor() {
  const ticks = Array.from({ length: 48 }, (_, i) => i * 7.5);
  const runes = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="doom-glow" />
      <svg className="doom-sigil" viewBox="-200 -200 400 400">
        <g fill="none" stroke="currentColor">
          <circle r="190" strokeWidth="2" />
          <circle r="172" strokeWidth="1" strokeDasharray="2 6" />
          <circle r="120" strokeWidth="2" />
          <circle r="62" strokeWidth="1.5" />
          <path d="M0 -120 L104 60 L-104 60 Z" strokeWidth="1.5" />
          <path d="M0 120 L104 -60 L-104 -60 Z" strokeWidth="1.5" />
          {ticks.map((a) => (
            <line key={a} x1="0" y1="-190" x2="0" y2={a % 30 === 0 ? -176 : -183} strokeWidth="1.5" transform={`rotate(${a})`} />
          ))}
          {runes.map((a) => (
            <path key={a} d="M-5 -150 L0 -140 L5 -150 M0 -140 L0 -130" strokeWidth="1.5" transform={`rotate(${a + 15})`} />
          ))}
        </g>
      </svg>
      <div className="doom-embers">
        {EMBERS.map(([left, size, dur, delay], i) => (
          <span
            key={i}
            className={`doom-ember ${i % 2 ? 'doom-ember-green' : ''}`}
            style={{ left: `${left}%`, width: size, height: size, animationDuration: `${dur}s`, animationDelay: `-${delay}s` }}
          />
        ))}
      </div>
    </div>
  );
}
