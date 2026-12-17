// Estadísticas propias (panel /admin/estadisticas): visitas y partidas por día.
// No guarda nada personal: cada navegador tiene un id al azar (linean:pid en localStorage),
// el mismo que ya usan las salas. Los días van en hora de Argentina.

const SCHEMA = `
CREATE TABLE IF NOT EXISTS visitors (
  pid       TEXT PRIMARY KEY,
  first_day TEXT NOT NULL,
  last_day  TEXT NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_visitors (
  day TEXT NOT NULL,
  pid TEXT NOT NULL,
  PRIMARY KEY (day, pid)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_players (
  day TEXT NOT NULL,
  pid TEXT NOT NULL,
  PRIMARY KEY (day, pid)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_counts (
  day   TEXT NOT NULL,
  key   TEXT NOT NULL,
  value INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, key)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS daily_refs (
  day TEXT NOT NULL,
  ref TEXT NOT NULL,
  pid TEXT NOT NULL,
  PRIMARY KEY (day, ref, pid)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_visitors_first_day ON visitors(first_day);
`;

// De dónde vino la visita: lineanicho.com/?ref=qr → "qr". Solo letras, números, - y _.
const REF = /^[a-z0-9_-]{1,24}$/;
export const cleanRef = (ref) => (typeof ref === 'string' && REF.test(ref.toLowerCase()) ? ref.toLowerCase() : null);

const PID = /^[A-Za-z0-9-]{8,64}$/;
export const validPid = (pid) => typeof pid === 'string' && PID.test(pid);

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
/** "2026-12-04" en hora de Argentina. */
export const today = (date = new Date()) => dayFormat.format(date);

export class Metrics {
  constructor(db) {
    this.db = db;
    db.exec(SCHEMA);
    this.stmt = {
      visitor: db.prepare(`
        INSERT INTO visitors (pid, first_day, last_day) VALUES (?, ?, ?)
        ON CONFLICT (pid) DO UPDATE SET last_day = excluded.last_day
      `),
      dailyVisitor: db.prepare('INSERT OR IGNORE INTO daily_visitors (day, pid) VALUES (?, ?)'),
      dailyPlayer: db.prepare('INSERT OR IGNORE INTO daily_players (day, pid) VALUES (?, ?)'),
      dailyRef: db.prepare('INSERT OR IGNORE INTO daily_refs (day, ref, pid) VALUES (?, ?, ?)'),
      count: db.prepare(`
        INSERT INTO daily_counts (day, key, value) VALUES (?, ?, ?)
        ON CONFLICT (day, key) DO UPDATE SET value = value + excluded.value
      `),
    };
  }

  /** Alguien abrió el juego. ref: de dónde vino (?ref=qr), si vino de algún lado. */
  visit(pid, ref = null) {
    if (!validPid(pid)) return;
    const from = cleanRef(ref);
    this.#safe(() => {
      const day = today();
      this.stmt.visitor.run(pid, day, day);
      this.stmt.dailyVisitor.run(day, pid);
      if (from) {
        this.stmt.dailyRef.run(day, from, pid);
        this.stmt.count.run(day, `ref_${from}`, 1); // escaneos/entradas (con repetidos)
      }
    });
  }

  /**
   * Arrancó o terminó una partida. mode: 'solo' | 'amigos'; phase: 'inicio' | 'fin'.
   * pids: quiénes jugaron (para contar personas distintas por día).
   * result (solo, al terminar): { puntos, gano }.
   */
  game(mode, phase, pids = [], result = null) {
    this.#safe(() => {
      const day = today();
      this.stmt.count.run(day, `${mode}_${phase}`, 1);
      if (result) {
        this.stmt.count.run(day, `${mode}_puntos`, Math.max(0, Math.round(result.puntos) || 0));
        if (result.gano) this.stmt.count.run(day, `${mode}_ganadas`, 1);
      }
      if (phase === 'inicio') {
        if (mode === 'amigos') this.stmt.count.run(day, 'amigos_jugadores', pids.length);
        for (const pid of pids) {
          if (!validPid(pid)) continue;
          this.stmt.dailyPlayer.run(day, pid);
          // Quien juega también visitó (por si el aviso de visita no llegó).
          this.stmt.visitor.run(pid, day, day);
          this.stmt.dailyVisitor.run(day, pid);
        }
      }
    });
  }

  /** Últimos `days` días (con hoy), del más nuevo al más viejo, más totales históricos. */
  report(days = 30) {
    const list = [];
    const now = Date.now();
    for (let i = 0; i < days; i++) list.push(today(new Date(now - i * 86_400_000)));
    const from = list.at(-1);

    const byDay = new Map(list.map((day) => [day, { day, visitantes: 0, nuevos: 0, jugadores: 0, sugerencias: 0, counts: {} }]));
    const q = (sql) => this.db.prepare(sql).all(from);
    for (const r of q('SELECT day, COUNT(*) AS n FROM daily_visitors WHERE day >= ? GROUP BY day')) {
      if (byDay.has(r.day)) byDay.get(r.day).visitantes = r.n;
    }
    for (const r of q('SELECT first_day AS day, COUNT(*) AS n FROM visitors WHERE first_day >= ? GROUP BY first_day')) {
      if (byDay.has(r.day)) byDay.get(r.day).nuevos = r.n;
    }
    for (const r of q('SELECT day, COUNT(*) AS n FROM daily_players WHERE day >= ? GROUP BY day')) {
      if (byDay.has(r.day)) byDay.get(r.day).jugadores = r.n;
    }
    for (const r of q('SELECT day, key, value FROM daily_counts WHERE day >= ?')) {
      if (byDay.has(r.day)) byDay.get(r.day).counts[r.key] = r.value;
    }
    // Sugerencias: created_at está en UTC; Argentina es UTC-3 todo el año.
    for (const r of q(`SELECT date(created_at, '-3 hours') AS day, COUNT(*) AS n FROM suggestions WHERE date(created_at, '-3 hours') >= ? GROUP BY 1`)) {
      if (byDay.has(r.day)) byDay.get(r.day).sugerencias = r.n;
    }

    const totals = this.db
      .prepare('SELECT key, SUM(value) AS n FROM daily_counts GROUP BY key')
      .all()
      .reduce((o, r) => ({ ...o, [r.key]: r.n }), {});
    totals.visitantes = this.db.prepare('SELECT COUNT(*) AS n FROM visitors').get().n;
    totals.desde = this.db.prepare('SELECT MIN(first_day) AS d FROM visitors').get().d;

    return { days: list.map((d) => byDay.get(d)), totals };
  }

  /**
   * Entradas por origen (?ref=), por día: personas distintas, entradas totales y cuántas
   * de esas personas jugaron ese mismo día. → { refs: ['qr', ...], days: [{ day, byRef: { qr: {...} } }], totals }
   */
  refReport(days = 30) {
    const list = [];
    const now = Date.now();
    for (let i = 0; i < days; i++) list.push(today(new Date(now - i * 86_400_000)));
    const from = list.at(-1);
    const rows = this.db
      .prepare(`
        SELECT r.day, r.ref, COUNT(*) AS personas,
               SUM(EXISTS (SELECT 1 FROM daily_players p WHERE p.day = r.day AND p.pid = r.pid)) AS jugaron,
               SUM(EXISTS (SELECT 1 FROM visitors v WHERE v.pid = r.pid AND v.first_day = r.day)) AS nuevos
        FROM daily_refs r WHERE r.day >= ? GROUP BY r.day, r.ref
      `)
      .all(from);
    const entradas = new Map(
      this.db
        .prepare(`SELECT day, substr(key, 5) AS ref, value FROM daily_counts WHERE key LIKE 'ref\\_%' ESCAPE '\\' AND day >= ?`)
        .all(from)
        .map((r) => [`${r.day}|${r.ref}`, r.value]),
    );
    const refs = [...new Set(rows.map((r) => r.ref))].sort();
    const byDay = new Map(list.map((day) => [day, { day, byRef: {} }]));
    for (const r of rows) {
      byDay.get(r.day).byRef[r.ref] = { personas: r.personas, jugaron: r.jugaron, nuevos: r.nuevos, entradas: entradas.get(`${r.day}|${r.ref}`) ?? r.personas };
    }
    const totals = this.db
      .prepare(`
        SELECT r.ref, COUNT(DISTINCT r.pid) AS personas,
               COUNT(DISTINCT CASE WHEN EXISTS (SELECT 1 FROM daily_players p WHERE p.day = r.day AND p.pid = r.pid) THEN r.pid END) AS jugaron
        FROM daily_refs r GROUP BY r.ref ORDER BY personas DESC
      `)
      .all();
    return { refs, days: list.map((d) => byDay.get(d)), totals };
  }

  /** Últimas sugerencias del buzón (más nuevas primero). */
  suggestions(limit = 300) {
    return this.db
      .prepare(`
        SELECT id, datetime(created_at, '-3 hours') AS fecha, question_prompt AS pregunta, text
        FROM suggestions ORDER BY id DESC LIMIT ?
      `)
      .all(limit);
  }

  // Las estadísticas nunca rompen el juego.
  #safe(fn) {
    try {
      this.db.exec('BEGIN IMMEDIATE');
      fn();
      this.db.exec('COMMIT');
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        /* no había transacción */
      }
      console.error('metrics:', err.message);
    }
  }
}
