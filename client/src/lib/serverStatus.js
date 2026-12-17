import { useSyncExternalStore } from 'react';
import { socket } from './socket';

// ¿El servidor responde? Se marca caído solo cuando algo falla (un pedido a la API o el socket
// de la sala), nunca por sondeo constante: así no se suma carga con mucha gente jugando.
// Mientras está caído se pregunta a /health cada pocos segundos hasta que vuelve (deploy).
const BASE = import.meta.env.VITE_SERVER_URL || '';
const RETRY_MS = 4000;

let down = false;
let timer = null;
const listeners = new Set();

function set(value) {
  if (down === value) return;
  down = value;
  for (const l of listeners) l();
}

async function probe() {
  try {
    const res = await fetch(`${BASE}/health`, { cache: 'no-store' });
    if (res.ok) {
      timer = null;
      return set(false);
    }
  } catch {
    // sigue caído
  }
  // Sin internet del lado del jugador no es una actualización nuestra: no mostrar ese aviso.
  if (navigator.onLine !== false) set(true);
  timer = setTimeout(probe, RETRY_MS);
}

/**
 * Algo falló contra el servidor. Se confirma con /health antes de mostrar el aviso
 * (un microcorte del celular no tiene que decir "estamos actualizando") y se sigue
 * probando hasta que vuelva.
 */
export function reportServerDown() {
  if (timer) return;
  timer = setTimeout(probe, 0);
}

/** Respuesta del servidor que indica que no está disponible (deploy en curso: 502/503/504). */
export const isUnavailable = (res) => res.status === 502 || res.status === 503 || res.status === 504;

socket.on('connect', () => set(false));
socket.on('disconnect', (reason) => {
  // 'io client disconnect' = salió de la sala a propósito; lo demás es corte.
  if (reason !== 'io client disconnect') reportServerDown();
});
socket.on('connect_error', () => reportServerDown());

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useServerDown = () => useSyncExternalStore(subscribe, () => down, () => false);
