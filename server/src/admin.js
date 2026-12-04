// Panel privado de estadísticas: /admin/estadisticas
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
const n = (v) => (v ?? 0).toLocaleString('es-AR');

export function statsPage({ days, totals }, { persistent }) {
  const t = days[0];
  const c = (d, k) => d.counts[k] ?? 0;
  const partidas = (d) => c(d, 'solo_inicio') + c(d, 'amigos_inicio');
  const max = Math.max(1, ...days.map(partidas));

  const card = (title, value, sub = '') => `
    <div class="card"><p class="k">${title}</p><p class="v">${value}</p>${sub ? `<p class="s">${sub}</p>` : ''}</div>`;

  const rows = days
    .map(
      (d, i) => `
      <tr${i === 0 ? ' class="hoy"' : ''}>
        <th scope="row">${i === 0 ? 'Hoy' : i === 1 ? 'Ayer' : label(d.day)}</th>
        <td>${n(d.visitantes)}</td>
        <td>${n(d.nuevos)}</td>
        <td>${n(d.jugadores)}</td>
        <td>${n(c(d, 'solo_inicio'))} <span class="m">/ ${n(c(d, 'solo_fin'))}</span></td>
        <td>${n(c(d, 'amigos_inicio'))} <span class="m">/ ${n(c(d, 'amigos_fin'))}</span></td>
        <td class="barcell"><span class="bar" style="width:${(partidas(d) / max) * 100}%"></span><b>${n(partidas(d))}</b></td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Estadísticas · Línea N</title>
<style>
  :root { --tunnel:#0b0d12; --platform:#151a24; --rail:#2a3140; --chalk:#f4f2ea; --mute:#aeaca4; --signal:#ffd400; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--tunnel); color:var(--chalk); font-family: system-ui, sans-serif; line-height:1.5; }
  main { max-width: 980px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { margin: 0 0 4px; font-size: 1.6rem; text-transform: uppercase; letter-spacing: -.02em; }
  h2 { margin: 32px 0 12px; font-size: .8rem; letter-spacing: .14em; text-transform: uppercase; color: var(--mute); }
  .m, .s { color: var(--mute); }
  .warn { border: 2px solid #ff4d4f; background: #ff4d4f1a; padding: 12px 14px; margin: 16px 0; }
  .cards { display:grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
  .card { border: 2px solid var(--rail); background: var(--platform); padding: 14px; }
  .card .k { margin:0; font-size:.75rem; letter-spacing:.12em; text-transform:uppercase; color:var(--mute); font-weight:700; }
  .card .v { margin:4px 0 0; font: 700 2rem/1.1 ui-monospace, monospace; color: var(--signal); }
  .card .s { margin:4px 0 0; font-size:.85rem; }
  .wrap { overflow-x: auto; border: 2px solid var(--rail); }
  table { border-collapse: collapse; width: 100%; min-width: 640px; font-variant-numeric: tabular-nums; }
  th, td { padding: 8px 10px; text-align: right; border-bottom: 1px solid var(--rail); white-space: nowrap; }
  th[scope=row], thead th:first-child { text-align: left; }
  thead th { font-size: .72rem; letter-spacing: .1em; text-transform: uppercase; color: var(--mute); background: var(--platform); }
  tr.hoy { background: #ffd4000f; }
  tr.hoy th { color: var(--signal); }
  .barcell { position: relative; min-width: 140px; }
  .bar { position:absolute; left:10px; top:50%; height:10px; transform:translateY(-50%); background: var(--signal); opacity:.35; max-width: calc(100% - 50px); }
  .barcell b { position: relative; }
  ul { padding-left: 18px; color: var(--mute); }
  a { color: var(--signal); }
</style></head>
<body><main>
  <h1>Estadísticas</h1>
  <p class="m">Línea N · días en hora de Argentina · se actualiza al recargar</p>
  ${
    persistent
      ? ''
      : '<p class="warn"><b>Ojo:</b> la base no está en un volumen (falta la variable <code>LINEAN_DB</code>), así que estos números se borran en cada deploy. Ver README → Railway.</p>'
  }

  <h2>Hoy</h2>
  <div class="cards">
    ${card('Visitantes', n(t.visitantes), 'personas que abrieron el juego')}
    ${card('Nuevos', n(t.nuevos), 'primera vez que entran')}
    ${card('Jugaron', n(t.jugadores), 'personas que arrancaron una partida')}
    ${card('Partidas', n(partidas(t)), `${n(c(t, 'solo_inicio'))} solo · ${n(c(t, 'amigos_inicio'))} con amigos`)}
  </div>

  <h2>Últimos ${days.length} días</h2>
  <div class="wrap"><table>
    <thead><tr>
      <th>Día</th><th>Visitantes</th><th>Nuevos</th><th>Jugaron</th>
      <th>Solo <span class="m">/ terminadas</span></th><th>Amigos <span class="m">/ terminadas</span></th><th>Partidas</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table></div>

  <h2>Desde que se mide${totals.desde ? ` (${esc(label(totals.desde))})` : ''}</h2>
  <div class="cards">
    ${card('Personas distintas', n(totals.visitantes))}
    ${card('Partidas solo', n(totals.solo_inicio), `${n(totals.solo_fin)} terminadas`)}
    ${card('Partidas con amigos', n(totals.amigos_inicio), `${n(totals.amigos_jugadores)} jugadores en total`)}
  </div>

  <h2>Cómo leerlo</h2>
  <ul>
    <li><b>Visitantes</b>: navegadores distintos que abrieron el juego ese día. La misma persona en el celu y en la compu cuenta dos veces; en modo incógnito, cada vez.</li>
    <li><b>Nuevos</b>: los que entraron por primera vez ese día. El primer día que se mide, todos cuentan como nuevos.</li>
    <li><b>Jugaron</b>: personas distintas que arrancaron al menos una partida (solo o con amigos).</li>
    <li><b>Partidas con amigos</b>: una por sala, no una por jugador.</li>
  </ul>
</main></body></html>`;
}
