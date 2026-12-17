import {
  INTRO_MS,
  LINE_COLORS,
  MAX_PLAYERS,
  QUESTIONS_PER_GAME,
  RECENT_LIMIT,
  REVEAL_MS,
  ROUND_SECONDS,
  buildQuestion,
  highlightAnswers,
  matchAnswer,
  publicQuestion,
} from '@linean/shared';

const ROUND_MS = ROUND_SECONDS * 1000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin I ni O para no confundir
const LOBBY_DROP_MS = 20_000; // en el lobby, quien se desconecta se va después de este tiempo
const EMPTY_ROOM_TTL = 2 * 60_000;

/**
 * Junta varias listas de ids (cada una de más vieja a más nueva) en una sola, también de más
 * vieja a más nueva. Cada id cuenta por la vez más reciente que lo vio cualquiera de las listas:
 * así lo que alguien jugó hace un minuto nunca queda como "viejo" por estar en la lista de otro.
 */
export function mergeRecent(lists) {
  const distance = new Map(); // id -> partidas/rondas desde que se jugó (0 = la última)
  for (const list of lists) {
    list.forEach((id, i) => {
      const d = list.length - 1 - i;
      if (!distance.has(id) || d < distance.get(id)) distance.set(id, d);
    });
  }
  return [...distance.keys()].sort((a, b) => distance.get(b) - distance.get(a));
}

/** Agrega `id` al final de `list` (sin repetir) y la recorta a RECENT_LIMIT. */
const pushRecent = (list, id) => [...list.filter((x) => x !== id), id].slice(-RECENT_LIMIT);

/**
 * Estados de una sala:
 * lobby → question → reveal → question → ... → finished → (restart) → lobby
 */
export class Room {
  constructor(io, code, store, metrics = null) {
    this.io = io;
    this.code = code;
    this.store = store;
    this.metrics = metrics; // estadísticas del panel /admin (opcional)
    this.players = new Map(); // playerId -> { id, name, color, score, connected, socketId }
    this.hostId = null;
    this.state = 'lobby';
    this.questions = [];
    this.roundIndex = -1;
    this.roundStartsAt = 0;
    this.roundEndsAt = 0;
    this.answers = new Map(); // playerId -> { input, display, points }
    this.lastReveal = null;
    this.played = []; // por ronda: { question, answers: { playerId: respuesta } }
    this.history = []; // ids de preguntas que ya salieron en esta sala, de más vieja a más nueva
    this.excluded = new Set(); // categorías que el conductor apagó (se guardan apagadas: las nuevas arrancan prendidas)
    this.gameOver = null;
    this.timer = null;
    this.dropTimers = new Map();
    this.lastActivity = Date.now();
  }

  get channel() {
    return `room:${this.code}`;
  }

  get question() {
    return this.questions[this.roundIndex];
  }

  connectedPlayers() {
    return [...this.players.values()].filter((p) => p.connected);
  }

  // ───────────────────────── Jugadores ─────────────────────────

  join(socket, { playerId, name, recent = [] }) {
    let player = this.players.get(playerId);
    if (!player) {
      if (this.state !== 'lobby') return { error: 'La partida ya arrancó. Esperá a la próxima.' };
      if (this.players.size >= MAX_PLAYERS) return { error: 'La sala está llena.' };
      const usedColors = new Set([...this.players.values()].map((p) => p.color));
      const color = LINE_COLORS.find((c) => !usedColors.has(c)) ?? LINE_COLORS[this.players.size % LINE_COLORS.length];
      player = { id: playerId, name: name || this.guestName(), color, score: 0, connected: true, socketId: socket.id, recent };
      this.players.set(playerId, player);
    } else {
      // Lo que el server ya sabe que jugó en esta sala se suma a lo que trae el navegador.
      player.recent = mergeRecent([recent, player.recent ?? []]).slice(-RECENT_LIMIT);
      // Reconexión (p. ej. el celu se bloqueó o perdió señal)
      player.connected = true;
      player.socketId = socket.id;
      player.name = name || player.name;
      clearTimeout(this.dropTimers.get(playerId));
      this.dropTimers.delete(playerId);
    }
    if (!this.hostId || !this.players.get(this.hostId)?.connected) this.hostId = playerId;

    socket.join(this.channel);
    socket.data.roomCode = this.code;
    socket.data.playerId = playerId;
    this.touch();
    this.broadcast();
    this.syncLateJoiner(socket, playerId);
    return { ok: true, room: this.snapshot() };
  }

  /** Cambia el nombre de un jugador (solo en la sala de espera). */
  rename(playerId, name) {
    const player = this.players.get(playerId);
    if (!player) return { error: 'No estás en esta sala' };
    if (this.state !== 'lobby') return { error: 'El nombre se cambia antes de arrancar' };
    if (!name) return { error: 'Escribí un nombre' };
    player.name = name;
    this.touch();
    this.broadcast();
    return { ok: true, room: this.snapshot() };
  }

  /** "Invitado N" con el número más chico libre, para quien entra sin nombre. */
  guestName() {
    const taken = new Set([...this.players.values()].map((p) => p.name));
    let n = 1;
    while (taken.has(`Invitado ${n}`)) n += 1;
    return `Invitado ${n}`;
  }

  leave(playerId) {
    if (!this.players.has(playerId)) return;
    if (this.state === 'lobby' || this.state === 'finished') this.players.delete(playerId);
    else this.players.get(playerId).connected = false;
    this.afterPlayerGone(playerId);
  }

  disconnect(playerId, socketId) {
    const player = this.players.get(playerId);
    // Si ya se reconectó con otro socket, ignoramos el disconnect viejo.
    if (!player || player.socketId !== socketId) return;
    player.connected = false;
    if (this.state === 'lobby') {
      this.dropTimers.set(
        playerId,
        setTimeout(() => {
          if (!this.players.get(playerId)?.connected) {
            this.players.delete(playerId);
            this.broadcast();
          }
        }, LOBBY_DROP_MS),
      );
    }
    this.afterPlayerGone(playerId);
  }

  afterPlayerGone(playerId) {
    if (this.hostId === playerId) this.hostId = this.connectedPlayers()[0]?.id ?? null;
    this.touch();
    this.broadcast();
    if (this.state === 'question') this.maybeEndEarly();
  }

  /** El conductor elige qué categorías juegan (solo en la sala de espera). `off`: las apagadas. */
  setCategories(byPlayerId, off) {
    if (byPlayerId !== this.hostId) return { error: 'Solo el conductor elige las categorías.' };
    if (this.state !== 'lobby') return { error: 'Las categorías se eligen antes de arrancar.' };
    const known = new Set(this.store.categoryList().map((c) => c.name));
    this.excluded = new Set(off.filter((name) => known.has(name)));
    this.touch();
    this.broadcast();
    return { ok: true, room: this.snapshot() };
  }

  categories() {
    try {
      return this.store.categoryList().map((c) => ({ ...c, on: !this.excluded.has(c.name) }));
    } catch (err) {
      console.error('categoryList:', err);
      return [];
    }
  }

  // ───────────────────────── Partida ─────────────────────────

  start(byPlayerId) {
    if (byPlayerId !== this.hostId) return { error: 'Solo quien creó la sala puede arrancar.' };
    if (this.state !== 'lobby') return { error: 'La partida ya está en curso.' };

    // Evitamos lo que ya salió en esta sala y lo que cualquiera de los presentes jugó hace poco.
    // Si no alcanza, se repiten primero las que nadie vio hace más tiempo.
    const avoid = mergeRecent([this.history, ...this.connectedPlayers().map((p) => p.recent ?? [])]);
    if (this.excluded.size && !this.categories().some((c) => c.on)) return { error: 'Prendé al menos una categoría.' };
    let questions;
    try {
      questions = this.store
        .pickGame(QUESTIONS_PER_GAME, avoid, { excluded: this.excluded })
        .map(buildQuestion)
        .filter((q) => q.answers.length > 0);
    } catch (err) {
      console.error('pickGame:', err);
      return { error: 'No se pudo leer la base de preguntas.' };
    }
    if (!questions.length) return { error: this.excluded.size ? 'No hay preguntas en las categorías elegidas.' : 'No hay preguntas cargadas en la base.' };

    for (const p of this.players.values()) p.score = 0;
    this.questions = questions;
    this.played = [];
    this.gameOver = null;
    this.roundIndex = -1;
    this.metrics?.game('amigos', 'inicio', this.connectedPlayers().map((p) => p.id));
    this.nextRound();
    return { ok: true };
  }

  restart(byPlayerId) {
    if (byPlayerId !== this.hostId) return { error: 'Solo el host puede reiniciar.' };
    if (this.state !== 'finished') return { error: 'La partida no terminó.' };
    clearTimeout(this.timer);
    // Los desconectados no vuelven al lobby
    for (const [id, p] of this.players) {
      if (!p.connected) this.players.delete(id);
      else p.score = 0;
    }
    this.state = 'lobby';
    this.roundIndex = -1;
    this.lastReveal = null;
    this.played = [];
    this.gameOver = null;
    this.broadcast();
    return { ok: true };
  }

  nextRound() {
    clearTimeout(this.timer);
    this.roundIndex += 1;
    if (this.roundIndex >= this.questions.length) return this.finish();

    const id = this.question.id;
    this.history = pushRecent(this.history, id);
    for (const p of this.players.values()) p.recent = pushRecent(p.recent ?? [], id);

    this.answers.clear();
    this.state = 'question';
    this.roundStartsAt = Date.now() + INTRO_MS;
    this.roundEndsAt = this.roundStartsAt + ROUND_MS;
    for (const p of this.players.values()) {
      if (p.connected) this.io.to(p.socketId).emit('round:start', this.roundPayload(p.id));
    }
    this.broadcast();
    // +300 ms de gracia por latencia
    this.timer = setTimeout(() => this.endRound(), this.roundEndsAt - Date.now() + 300);
  }

  roundPayload(playerId) {
    const now = Date.now();
    return {
      index: this.roundIndex,
      total: this.questions.length,
      question: publicQuestion(this.question),
      // Duraciones relativas (no timestamps) para no depender del reloj del celular.
      introMs: Math.max(0, this.roundStartsAt - now),
      durationMs: Math.max(0, this.roundEndsAt - Math.max(now, this.roundStartsAt)),
      answered: [...this.answers.keys()],
      mine: this.answers.get(playerId) ?? null,
    };
  }

  submit(playerId, text) {
    if (this.state !== 'question') return { ok: false, reason: 'closed' };
    if (!this.players.has(playerId)) return { ok: false, reason: 'closed' };
    if (this.answers.has(playerId)) return { ok: false, reason: 'locked' };
    if (!text) return { ok: false, reason: 'invalid' };

    const match = matchAnswer(this.question, text);
    // Respuesta inválida: puede seguir intentando hasta que se acabe el tiempo.
    if (!match) return { ok: false, reason: 'invalid' };

    const entry = { input: text, display: match.display, points: match.points };
    this.answers.set(playerId, entry);
    this.touch();
    this.io.to(this.channel).emit('round:progress', { answered: [...this.answers.keys()] });
    this.maybeEndEarly();
    return { ok: true, ...entry };
  }

  maybeEndEarly() {
    const active = this.connectedPlayers();
    if (active.length > 0 && active.every((p) => this.answers.has(p.id))) {
      clearTimeout(this.timer);
      // Pequeña pausa para que el último vea su confirmación
      this.timer = setTimeout(() => this.endRound(), 700);
    }
  }

  endRound() {
    if (this.state !== 'question') return;
    clearTimeout(this.timer);
    this.state = 'reveal';

    const results = [...this.players.values()].map((p) => {
      const a = this.answers.get(p.id);
      const points = a?.points ?? 0;
      p.score += points;
      return { id: p.id, name: p.name, color: p.color, answer: a?.display ?? null, points };
    });
    results.sort((a, b) => b.points - a.points);

    // Estadísticas reales: cada respuesta válida de la ronda suma una elección.
    const picked = Object.fromEntries([...this.answers].map(([id, a]) => [id, a.display]));
    this.played.push({ question: this.question, answers: picked });
    try {
      this.store.recordPicks(this.question.id, Object.values(picked));
    } catch (err) {
      console.error('recordPicks:', err); // si falla la estadística, la partida sigue
    }

    this.lastReveal = {
      index: this.roundIndex,
      total: this.questions.length,
      results,
      highlights: highlightAnswers(this.question),
      scoreboard: this.scoreboard(),
      nextInMs: REVEAL_MS,
    };
    this.io.to(this.channel).emit('round:end', this.lastReveal);
    this.broadcast();
    this.timer = setTimeout(() => this.nextRound(), REVEAL_MS);
  }

  finish() {
    clearTimeout(this.timer);
    this.state = 'finished';
    this.metrics?.game('amigos', 'fin');
    this.gameOver = { ranking: this.scoreboard(), rounds: this.crowdSummary() };
    this.io.to(this.channel).emit('game:over', this.gameOver);
    this.broadcast();
  }

  // ───────────────────────── Sync ─────────────────────────

  syncLateJoiner(socket, playerId) {
    if (this.state === 'question') socket.emit('round:start', this.roundPayload(playerId));
    else if (this.state === 'reveal' && this.lastReveal) {
      socket.emit('round:start', this.roundPayload(playerId));
      socket.emit('round:end', this.lastReveal);
    } else if (this.state === 'finished') socket.emit('game:over', { ...this.gameOver, ranking: this.scoreboard() });
  }

  /** Por pregunta jugada: % real de la gente (todas las partidas) + qué eligió cada jugador. */
  crowdSummary() {
    try {
      const crowd = this.store.crowd(
        this.played.map(({ question: q, answers }) => ({ id: q.id, category: q.category, prompt: q.prompt, chosen: Object.values(answers) })),
      );
      return crowd.map((r, i) => ({ ...r, answers: this.played[i].answers }));
    } catch (err) {
      console.error('crowdSummary:', err);
      return [];
    }
  }

  scoreboard() {
    return [...this.players.values()]
      .map(({ id, name, color, score, connected }) => ({ id, name, color, score, connected }))
      .sort((a, b) => b.score - a.score);
  }

  snapshot() {
    return {
      code: this.code,
      hostId: this.hostId,
      state: this.state,
      roundIndex: this.roundIndex,
      totalRounds: this.questions.length || QUESTIONS_PER_GAME,
      players: [...this.players.values()].map(({ id, name, color, score, connected }) => ({ id, name, color, score, connected })),
      // Solo hace falta para elegirlas en la sala de espera.
      categories: this.state === 'lobby' ? this.categories() : undefined,
    };
  }

  broadcast() {
    this.io.to(this.channel).emit('room:update', this.snapshot());
  }

  touch() {
    this.lastActivity = Date.now();
  }

  dispose() {
    clearTimeout(this.timer);
    for (const t of this.dropTimers.values()) clearTimeout(t);
  }
}

export class RoomManager {
  constructor(io, store, metrics = null) {
    this.io = io;
    this.store = store;
    this.metrics = metrics;
    this.rooms = new Map();
    // Limpieza periódica de salas vacías
    setInterval(() => this.sweep(), 30_000).unref();
  }

  get size() {
    return this.rooms.size;
  }

  /** Foto del momento para el panel: salas abiertas, cuántas están en partida y gente conectada. */
  live() {
    let playing = 0;
    let players = 0;
    for (const room of this.rooms.values()) {
      const n = room.connectedPlayers().length;
      players += n;
      if (n && room.state !== 'lobby' && room.state !== 'finished') playing++;
    }
    return { rooms: this.rooms.size, playing, players };
  }

  /** Detalle de cada sala con alguien conectado (para el panel), las en partida primero. */
  liveRooms() {
    const order = { question: 0, reveal: 0, lobby: 1, finished: 2 };
    return [...this.rooms.values()]
      .map((room) => ({
        code: room.code,
        state: room.state,
        players: room.connectedPlayers().length,
        total: room.players.size,
        round: room.roundIndex + 1,
        rounds: room.questions.length,
        category: room.state === 'question' || room.state === 'reveal' ? room.question?.category ?? null : null,
      }))
      .filter((r) => r.players > 0)
      .sort((a, b) => (order[a.state] ?? 3) - (order[b.state] ?? 3) || b.players - a.players);
  }

  create() {
    let code;
    do {
      code = Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room(this.io, code, this.store, this.metrics);
    this.rooms.set(code, room);
    return room;
  }

  get(code) {
    return code ? this.rooms.get(code) : undefined;
  }

  sweep() {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (room.connectedPlayers().length === 0 && now - room.lastActivity > EMPTY_ROOM_TTL) {
        room.dispose();
        this.rooms.delete(code);
      }
    }
  }
}
