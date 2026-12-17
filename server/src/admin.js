// Panel privado de estadísticas: /admin/estadisticas (?tab=resumen | qr | sugerencias)
// Se protege con la variable de entorno ADMIN_PASSWORD (en Railway: Variables).
// Sin esa variable el panel no existe (404). El navegador pide usuario y contraseña:
// el usuario puede ser cualquiera, la contraseña es ADMIN_PASSWORD.
import { timingSafeEqual } from 'node:crypto';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function passwordOk(req, password) {
  const [scheme, encoded] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Basic' || !encoded) return false;
  const given = Buffer.from(Buffer.from(encoded, 'base64').toString('utf8').split(':').slice(1).join(':'));
  const want = Buffer.from(password);
  return given.length === want.length && timingSafeEqual(given, want);
}

/** Middleware: 404 si no hay contraseña configurada; pide usuario/contraseña si no coincide. */
export function adminAuth(password) {
  const failures = new Map(); // ip -> { n, until } (frena a quien prueba contraseñas)
  return (req, res, next) => {
    if (!password) return res.status(404).type('text').send('No encontrado');
    const f = failures.get(req.ip);
    if (f && f.n >= 10 && Date.now() < f.until) return res.status(429).type('text').send('Demasiados intentos. Probá en 15 minutos.');
    if (passwordOk(req, password)) {
      failures.delete(req.ip);
      return next();
    }
    if (req.headers.authorization) {
      const n = (f?.n ?? 0) + 1;
      failures.set(req.ip, { n, until: Date.now() + 15 * 60_000 });
    }
    res.set('WWW-Authenticate', 'Basic realm="Linea N admin", charset="UTF-8"').status(401).type('text').send('Necesitás la contraseña.');
  };
}

const DAY_NAMES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const label = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  return `${DAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d}/${m}`;
};
const dayName = (day, i) => (i === 0 ? 'Hoy' : i === 1 ? 'Ayer' : label(day));
const n = (v) => Math.round(v ?? 0).toLocaleString('es-AR');
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–');
const avg = (a, b) => (b ? n(a / b) : '–');

const card = (title, value, sub = '') => `
  <div class="card"><p class="k">${title}</p><p class="v">${value}</p>${sub ? `<p class="s">${sub}</p>` : ''}</div>`;

const table = (head, rows, minWidth = 640) => `
  <div class="wrap"><table style="min-width:${minWidth}px">
    <thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;

// ───────────── Pestaña Resumen ─────────────
function resumen({ days, totals }) {
  const t = days[0];
  const c = (d, k) => d.counts[k] ?? 0;
  const partidas = (d) => c(d, 'solo_inicio') + c(d, 'amigos_inicio');
  const max = Math.max(1, ...days.map(partidas));

  const rows = days
    .map(
      (d, i) => `
      <tr${i === 0 ? ' class="hoy"' : ''}>
        <th scope="row">${dayName(d.day, i)}</th>
        <td>${n(d.visitantes)}</td>
        <td>${n(d.nuevos)}</td>
        <td>${n(d.visitantes - d.nuevos)}</td>
        <td>${n(d.jugadores)} <span class="m">${pct(d.jugadores, d.visitantes)}</span></td>
        <td>${n(c(d, 'solo_inicio'))}</td>
        <td>${n(c(d, 'solo_fin'))} <span class="m">${pct(c(d, 'solo_fin'), c(d, 'solo_inicio'))}</span></td>
        <td>${n(c(d, 'solo_ganadas'))} <span class="m">${pct(c(d, 'solo_ganadas'), c(d, 'solo_fin'))}</span></td>
        <td>${avg(c(d, 'solo_puntos'), c(d, 'solo_fin'))}</td>
        <td>${n(c(d, 'amigos_inicio'))}</td>
        <td>${avg(c(d, 'amigos_jugadores'), c(d, 'amigos_inicio'))}</td>
        <td>${n(d.sugerencias)}</td>
        <td class="barcell"><span class="bar" style="width:${(partidas(d) / max) * 100}%"></span><b>${n(partidas(d))}</b></td>
      </tr>`,
    )
    .join('');

  return `
  <h2>Hoy</h2>
  <div class="cards">
    ${card('Visitantes', n(t.visitantes), `${n(t.nuevos)} nuevos · ${n(t.visitantes - t.nuevos)} volvieron`)}
    ${card('Jugaron', n(t.jugadores), `${pct(t.jugadores, t.visitantes)} de los que entraron`)}
    ${card('Partidas', n(partidas(t)), `${n(c(t, 'solo_inicio'))} solo · ${n(c(t, 'amigos_inicio'))} con amigos`)}
    ${card('Ganaron solo', n(c(t, 'solo_ganadas')), `${pct(c(t, 'solo_ganadas'), c(t, 'solo_fin'))} de las terminadas · promedio ${avg(c(t, 'solo_puntos'), c(t, 'solo_fin'))} pts`)}
    ${card('Salas con amigos', n(c(t, 'amigos_inicio')), `${avg(c(t, 'amigos_jugadores'), c(t, 'amigos_inicio'))} jugadores por sala`)}
    ${card('Sugerencias', n(t.sugerencias), '<a href="?tab=sugerencias">leerlas</a>')}
  </div>

  <h2>Últimos ${days.length} días</h2>
  ${table(
    ['Día', 'Visitantes', 'Nuevos', 'Volvieron', 'Jugaron', 'Solo', 'Terminadas', 'Ganadas', 'Pts prom.', 'Salas', 'Jug./sala', 'Sugerencias', 'Partidas'],
    rows,
    1100,
  )}

  <h2>Desde que se mide${totals.desde ? ` (${esc(label(totals.desde))})` : ''}</h2>
  <div class="cards">
    ${card('Personas distintas', n(totals.visitantes))}
    ${card('Partidas solo', n(totals.solo_inicio), `${n(totals.solo_fin)} terminadas · ${n(totals.solo_ganadas)} ganadas`)}
    ${card('Salas con amigos', n(totals.amigos_inicio), `${n(totals.amigos_jugadores)} jugadores en total`)}
  </div>

  <h2>Cómo leerlo</h2>
  <ul>
    <li><b>Visitantes</b>: navegadores distintos que abrieron el juego ese día (la misma persona en el celu y en la compu cuenta dos veces). <b>Volvieron</b>: los que ya habían entrado otro día.</li>
    <li><b>Jugaron</b>: personas distintas que arrancaron al menos una partida; el % es sobre los visitantes.</li>
    <li><b>Terminadas</b> y <b>Ganadas</b>: partidas solo que llegaron al final y las que pasaron la meta. Pts prom. es el puntaje promedio de las terminadas.</li>
    <li><b>Salas</b>: partidas con amigos (una por sala, no una por jugador). Jug./sala es el promedio de jugadores.</li>
    <li>Las partidas ganadas y el puntaje se miden desde el 14/12; antes de esa fecha aparecen en 0.</li>
  </ul>`;
}

// ───────────── Pestaña QR ─────────────
function qr({ refs, days, totals }) {
  const head = refs.length ? refs : ['sticker'];
  const total = (ref) => totals.find((t) => t.ref === ref) ?? { personas: 0, jugaron: 0 };
  const rows = days
    .map((d, i) => {
      const cells = head
        .map((ref) => {
          const r = d.byRef[ref];
          return r
            ? `<td>${n(r.personas)} <span class="m">(${n(r.entradas)})</span></td><td>${n(r.nuevos)}</td><td>${n(r.jugaron)} <span class="m">${pct(r.jugaron, r.personas)}</span></td>`
            : '<td class="m">0</td><td class="m">0</td><td class="m">0</td>';
        })
        .join('');
      return `<tr${i === 0 ? ' class="hoy"' : ''}><th scope="row">${dayName(d.day, i)}</th>${cells}</tr>`;
    })
    .join('');

  return `
  <h2>Entradas por QR y links</h2>
  <div class="cards">
    ${head.map((ref) => card(`Origen: ${esc(ref)}`, n(total(ref).personas), `personas distintas · ${n(total(ref).jugaron)} jugaron (${pct(total(ref).jugaron, total(ref).personas)})`)).join('')}
  </div>
  <p class="m">Cuenta a quienes entran con un link que tiene <code>?utm_source=</code> o <code>?ref=</code>.
  El QR del sticker (<code>lineanicho.com/?utm_source=sticker&amp;utm_medium=qr</code>) aparece como <b>sticker</b>.
  Para un flyer o una red social usá otro nombre (por ejemplo <code>?utm_source=flyer</code> o <code>?utm_source=instagram</code>)
  y aparece como una columna nueva. Se mide desde el 15/12: los escaneos de antes no quedaron acá, pero sí en Google Analytics (Adquisición → Fuente "sticker").</p>

  <h2>Últimos ${days.length} días</h2>
  ${table(['Día', ...head.flatMap((ref) => [`${esc(ref)}: personas <span class="m">(escaneos)</span>`, 'Nuevos', 'Jugaron'])], rows, 360 + head.length * 300)}`;
}

// ───────────── Pestaña Sugerencias ─────────────
function sugerencias(list) {
  if (!list.length) return '<h2>Sugerencias</h2><p class="m">Todavía no hay sugerencias.</p>';
  const items = list
    .map(
      (s) => `
      <li class="sug">
        <p class="meta">${esc(s.fecha?.slice(0, 16))}${s.pregunta ? ` · sobre <b>${esc(s.pregunta)}</b>` : ' · general'}</p>
        <p class="txt">${esc(s.text)}</p>
      </li>`,
    )
    .join('');
  return `<h2>Últimas ${list.length} sugerencias</h2><ul class="sugs">${items}</ul>`;
}

/** "Ahora mismo": para elegir cuándo actualizar (cada deploy corta las salas con amigos en curso). */
const STATE_NAMES = { lobby: 'Sala de espera', question: 'Jugando', reveal: 'Jugando', finished: 'Viendo resultados' };

/** Contenido del bloque "Ahora mismo" (también lo pide la página cada 10 s con ?parte=ahora). */
export function liveSection(l) {
  const p = l.people;
  const tip = l.playing + l.solo === 0
    ? 'Nadie jugando: buen momento para subir cambios.'
    : l.playing === 0
      ? 'Solo hay partidas individuales: siguen andando durante un deploy (solo puede fallar el porcentaje del final).'
      : `Si subís cambios ahora, ${l.playing === 1 ? 'la sala en partida se corta' : `las ${l.playing} salas en partida se cortan`}. Mejor esperar a que bajen.`;

  const rows = l.list
    .map(
      (r) => `<tr>
        <th scope="row"><code>${esc(r.code)}</code></th>
        <td class="l"><span class="dot${r.state === 'question' || r.state === 'reveal' ? ' on' : ''}"></span>${STATE_NAMES[r.state] ?? esc(r.state)}</td>
        <td>${n(r.players)}${r.total > r.players ? ` <span class="m">de ${n(r.total)}</span>` : ''}</td>
        <td>${r.rounds && r.state !== 'lobby' ? `${Math.min(r.round, r.rounds)}/${r.rounds}` : '<span class="m">–</span>'}</td>
        <td class="l">${r.category ? esc(r.category) : '<span class="m">–</span>'}</td>
      </tr>`,
    )
    .join('');

  return `
  <div class="cards">
    ${card('En la página', n(p.total), `${n(p.inicio)} en el inicio · ${n(p.solo)} jugando solo · ${n(p.sala + p.partida)} en salas`)}
    ${card('Partidas en vivo', n(l.playing + l.solo), `${n(l.playing)} con amigos · ${n(l.solo)} solo`)}
    ${card('Jugando con amigos', n(l.players), `${n(l.rooms)} ${l.rooms === 1 ? 'sala abierta' : 'salas abiertas'}`)}
    ${card('Solo, última hora', n(l.soloHour.started), `${n(l.soloHour.finished)} terminadas (${pct(l.soloHour.finished, l.soloHour.started)})`)}
  </div>
  <p class="${l.playing ? 'warn' : 's'}">${tip}</p>
  ${
    rows
      ? table(['Sala', 'Estado', 'Conectados', 'Ronda', 'Categoría'], rows, 560)
      : '<p class="m">No hay salas con amigos abiertas.</p>'
  }
  <p class="m small">«En la página»: pestañas abiertas y visibles en el último minuto. «Partidas en vivo» cuenta las salas en juego y las partidas solo empezadas en los últimos 10 min sin terminar.
  Todo esto vive en memoria: arranca de cero en cada deploy (server encendido hace ${l.uptimeMin < 60 ? `${n(l.uptimeMin)} min` : `${n(l.uptimeMin / 60)} h`}).</p>`;
}

function live(l) {
  if (!l) return '';
  return `<h2 class="livehead"><span class="pulse" aria-hidden="true"></span>Ahora mismo <span class="m" id="ahora-estado">· se actualiza cada 10 s</span></h2>
<section id="ahora" aria-live="polite">${liveSection(l)}</section>
<script>
(() => {
  const box = document.getElementById('ahora');
  const status = document.getElementById('ahora-estado');
  async function refresh() {
    if (document.hidden) return;
    try {
      const res = await fetch(location.pathname + '?parte=ahora', { cache: 'no-store', credentials: 'same-origin' });
      if (!res.ok) throw new Error(res.status);
      box.innerHTML = await res.text();
      status.textContent = '· actualizado ' + new Date().toLocaleTimeString('es-AR');
    } catch {
      status.textContent = '· sin conexión con el server (¿deploy en curso?)';
    }
  }
  setInterval(refresh, 10000);
  document.addEventListener('visibilitychange', refresh);
})();
</script>`;
}

export function statsPage(data, { persistent }) {
  const { tab } = data;
  const body = live(data.live) + (tab === 'qr' ? qr(data.refs) : tab === 'sugerencias' ? sugerencias(data.suggestions) : resumen(data.report));
  const tabLink = (id, text) => `<a href="?tab=${id}" class="tab${tab === id ? ' on' : ''}"${tab === id ? ' aria-current="page"' : ''}>${text}</a>`;

  return `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Estadísticas · Línea N</title>
<style>
  :root { --tunnel:#0b0d12; --platform:#151a24; --rail:#2a3140; --chalk:#f4f2ea; --mute:#aeaca4; --signal:#ffd400; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--tunnel); color:var(--chalk); font-family: system-ui, sans-serif; line-height:1.5; }
  main { max-width: 1180px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { margin: 0 0 4px; font-size: 1.6rem; text-transform: uppercase; letter-spacing: -.02em; }
  h2 { margin: 32px 0 12px; font-size: .8rem; letter-spacing: .14em; text-transform: uppercase; color: var(--mute); }
  .m, .s { color: var(--mute); }
  .warn { border: 2px solid #ff4d4f; background: #ff4d4f1a; padding: 12px 14px; margin: 16px 0; }
  nav { display:flex; flex-wrap:wrap; gap:8px; margin-top:16px; }
  .tab { display:inline-flex; align-items:center; min-height:48px; padding:0 18px; border:2px solid var(--rail); color:var(--chalk); text-decoration:none; font-weight:700; text-transform:uppercase; font-size:.85rem; letter-spacing:.06em; }
  .tab.on { background: var(--signal); color: var(--tunnel); border-color: var(--signal); }
  .cards { display:grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; }
  .card { border: 2px solid var(--rail); background: var(--platform); padding: 14px; }
  .card .k { margin:0; font-size:.75rem; letter-spacing:.12em; text-transform:uppercase; color:var(--mute); font-weight:700; }
  .card .v { margin:4px 0 0; font: 700 2rem/1.1 ui-monospace, monospace; color: var(--signal); }
  .card .s { margin:4px 0 0; font-size:.85rem; }
  .wrap { overflow-x: auto; border: 2px solid var(--rail); }
  table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
  th, td { padding: 8px 10px; text-align: right; border-bottom: 1px solid var(--rail); white-space: nowrap; }
  th[scope=row], thead th:first-child { text-align: left; }
  thead th { font-size: .72rem; letter-spacing: .08em; text-transform: uppercase; color: var(--mute); background: var(--platform); }
  tr.hoy { background: #ffd4000f; }
  tr.hoy th { color: var(--signal); }
  .barcell { position: relative; min-width: 140px; }
  .bar { position:absolute; left:10px; top:50%; height:10px; transform:translateY(-50%); background: var(--signal); opacity:.35; max-width: calc(100% - 50px); }
  .barcell b { position: relative; }
  ul { padding-left: 18px; color: var(--mute); }
  .sugs { list-style: none; padding: 0; display: grid; gap: 10px; color: var(--chalk); }
  .sug { border: 2px solid var(--rail); background: var(--platform); padding: 12px 14px; }
  .sug .meta { margin: 0; font-size: .8rem; color: var(--mute); }
  .sug .txt { margin: 4px 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  code { background: var(--platform); padding: 1px 5px; }
  a { color: var(--signal); }
  td.l { text-align: left; }
  .small { font-size: .85rem; }
  .livehead { display:flex; align-items:center; gap:8px; }
  .livehead .m { text-transform:none; letter-spacing:0; font-weight:400; }
  .pulse { width:10px; height:10px; border-radius:50%; background:#3ee08f; animation: pulse 1.6s ease-in-out infinite; }
  @keyframes pulse { 50% { opacity:.3; transform:scale(.8); } }
  .dot { display:inline-block; width:8px; height:8px; margin-right:8px; border-radius:50%; background: var(--rail); }
  .dot.on { background:#3ee08f; }
  #ahora .wrap { margin-top: 12px; }
  @media (prefers-reduced-motion: reduce) { .pulse { animation:none; } }
</style></head>
<body><main>
  <h1>Estadísticas</h1>
  <p class="m">Línea N · días en hora de Argentina · se actualiza al recargar</p>
  ${
    persistent
      ? ''
      : '<p class="warn"><b>Ojo:</b> la base no está en un volumen (falta la variable <code>LINEAN_DB</code>), así que estos números se borran en cada deploy. Ver README → Railway.</p>'
  }
  <nav aria-label="Secciones">${tabLink('resumen', 'Resumen')}${tabLink('qr', 'QR')}${tabLink('sugerencias', 'Sugerencias')}</nav>
  ${body}
</main></body></html>`;
}
