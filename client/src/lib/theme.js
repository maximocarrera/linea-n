import { useSyncExternalStore } from 'react';
import { TERMINAL_STATION } from '@linean/shared';
import { local } from './storage';

// Modos visuales (filtros estéticos: pisan tokens y suman decorado, el juego es el mismo).
//   subte    → el de siempre
//   navidad  → solo en diciembre; es el modo por defecto ese mes si la persona no eligió otro
//   vice     → Modo Vice City (atardecer neón)
//   doomsday → fin del mundo: acero oscuro, verde esmeralda, runas y brasas
// index.html aplica el guardado antes de que cargue React (así no parpadea el tema viejo):
// si cambiás las reglas de acá, cambialas también ahí.
const KEY = 'linean:modo';
const OLD_KEY = 'linean:theme'; // versión anterior (solo guardaba 'vice' o 'subte')

export const isChristmasSeason = (d = new Date()) => d.getMonth() === 11;

export const THEMES = [
  { id: 'subte', label: 'Clásico', color: '#0b0d12', terminal: TERMINAL_STATION },
  { id: 'navidad', label: 'Navidad', color: '#0b0d12', terminal: 'Polo Norte', seasonal: isChristmasSeason },
  { id: 'vice', label: 'Vice City', color: '#140a24', terminal: 'Vice City' },
  { id: 'doomsday', label: 'Doomsday', color: '#07090a', terminal: 'Fin del Mundo' },
];

export const availableThemes = () => THEMES.filter((t) => !t.seasonal || t.seasonal());

function resolve(saved) {
  const ok = availableThemes().some((t) => t.id === saved);
  if (ok) return saved;
  return isChristmasSeason() ? 'navidad' : 'subte';
}

// Link directo a un modo (?modo=doomsday): se aplica y queda guardado.
const fromUrl = new URLSearchParams(location.search).get('modo');
let current = resolve(fromUrl ?? local.get(KEY, null) ?? (local.get(OLD_KEY, null) === 'vice' ? 'vice' : null));
if (fromUrl && fromUrl === current) local.set(KEY, current);
const listeners = new Set();

function apply(theme) {
  const root = document.documentElement;
  if (theme === 'subte') delete root.dataset.theme;
  else root.dataset.theme = theme;
  const color = THEMES.find((t) => t.id === theme)?.color ?? '#0b0d12';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

apply(current); // por si index.html no pudo (o el mes cambió con la página abierta)

export function setTheme(theme) {
  current = resolve(theme);
  apply(current);
  local.set(KEY, current);
  for (const fn of listeners) fn();
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useTheme() {
  return [useSyncExternalStore(subscribe, () => current), setTheme];
}

/** La cabecera (meta del recorrido) cambia con el modo: Vice City, Polo Norte, Fin del Mundo. */
export function useTerminal() {
  const theme = useTheme()[0];
  return THEMES.find((t) => t.id === theme)?.terminal ?? TERMINAL_STATION;
}
