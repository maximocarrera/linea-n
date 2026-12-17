import { buildQuestion } from '@linean/shared';
import { getPlayerId } from './storage';
import { isUnavailable, reportServerDown } from './serverStatus';

const BASE = import.meta.env.VITE_SERVER_URL || '';

/** fetch que avisa al cartel de arriba si el servidor no responde (p. ej. durante un deploy). */
async function call(url, options) {
  let res;
  try {
    res = await fetch(url, options);
  } catch (err) {
    if (err?.name !== 'AbortError') reportServerDown();
    throw err;
  }
  if (isUnavailable(res)) reportServerDown();
  return res;
}

/** Resumen de la base para la portada: { questions, answers, categories[], samples[] }. */
export async function fetchStats({ signal } = {}) {
  const res = await call(`${BASE}/api/stats`, { signal });
  if (!res.ok) throw new Error('Sin datos del servidor');
  return res.json();
}

/** Pide las preguntas de una partida solo, evitando las jugadas hace poco. → { gameId, questions } */
export async function fetchSoloGame(recent = [], { signal } = {}) {
  const params = new URLSearchParams();
  if (recent.length) params.set('exclude', recent.join(','));
  params.set('pid', getPlayerId()); // id al azar del navegador, para contar personas en las estadísticas
  const res = await call(`${BASE}/api/solo-game?${params}`, { cache: 'no-store', signal });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No se pudo conectar con el servidor.');
  return { gameId: data.gameId, questions: data.questions.map(buildQuestion).filter((q) => q.answers.length > 0) };
}

async function postJson(path, body) {
  const res = await call(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'No se pudo conectar con el servidor.');
  return data;
}

// Un solo envío por partida (React StrictMode o re-montajes pueden pedirlo dos veces).
const soloResults = new Map();

/** Manda lo que respondiste en la partida solo y devuelve el % real de la gente por pregunta. */
export function sendSoloResults(gameId, plays) {
  if (!soloResults.has(gameId)) {
    const p = postJson(`/api/solo-game/${encodeURIComponent(gameId)}/results`, { plays }).then((d) => d.rounds ?? []);
    p.catch(() => soloResults.delete(gameId)); // si falla, se puede reintentar
    soloResults.set(gameId, p);
  }
  return soloResults.get(gameId);
}

/** Aviso de visita para el panel de estadísticas (una vez por carga de página; si falla, nada). */
let visited = false;
export function sendVisit() {
  if (visited) return;
  visited = true;
  // ?ref=qr (el QR del sticker, un flyer, etc.): se manda una vez y se saca de la URL
  // para que no se cuente de nuevo si comparten el link.
  // También vale utm_source (el QR del sticker: ?utm_source=sticker&utm_medium=qr). Ese no se
  // borra de la URL: Google Analytics lo lee para saber de dónde vino la visita.
  const params = new URLSearchParams(location.search);
  const ref = params.get('ref') || params.get('utm_source');
  if (params.has('ref')) {
    params.delete('ref');
    const rest = params.toString();
    history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
  }
  fetch(`${BASE}/api/visit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pid: getPlayerId(), ref }),
    keepalive: true,
  }).catch(() => {});
}

/**
 * "Sigo acá" para el panel (cuánta gente hay en la página ahora): al cambiar de pantalla y cada
 * 30 s mientras la pestaña está visible. Solo el id al azar del navegador y la pantalla.
 */
let pingScreen = 'inicio';
let pingTimer = null;
function ping() {
  if (document.visibilityState !== 'visible') return;
  fetch(`${BASE}/api/ping`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pid: getPlayerId(), screen: pingScreen }),
    keepalive: true,
  }).catch(() => {});
}
export function setPresence(screen) {
  if (screen === pingScreen && pingTimer) return;
  pingScreen = screen;
  if (!pingTimer) {
    pingTimer = setInterval(ping, 30_000);
    document.addEventListener('visibilitychange', ping);
  }
  ping();
}

/** Buzón: { text, questionId?, website (campo trampa) }. */
export const sendSuggestion = (payload) => postJson('/api/suggestions', payload);
