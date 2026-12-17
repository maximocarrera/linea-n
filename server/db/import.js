// Carga las preguntas de server/data/preguntas/*.txt en la base.
//   npm run db:import                 → valida y carga todos los archivos
//   npm run db:import -- --check      → solo valida, no escribe nada
//   npm run db:import -- seleccion    → solo los archivos cuyo nombre contenga "seleccion"
//   npm run db:borradores             → solo valida server/data/preguntas-borrador/ (no escribe nada)
//
// Cada archivo es la fuente de verdad de SU pregunta: al importar se reemplazan sus respuestas.
// Las preguntas que no tienen archivo quedan como están.
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DB_PATH, openDb } from '../src/db.js';
import { prepareImage, pruneImages } from './images.js';

const PHOTO_CATEGORY = 'Foto';
const PHOTO_WIDTH = 2400; // no agranda: una foto más chica queda en su tamaño
const PHOTO_QUALITY = 92;
import { parseQuestionFile } from './questions-file.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
// Borradores: preguntas nuevas para revisar antes de pasarlas a preguntas/. Siempre en modo --check.
const drafts = args.includes('--borradores');
export const QUESTIONS_DIR = path.resolve(
  drafts ? path.join(__dirname, '../data/preguntas-borrador') : (process.env.LINEAN_QUESTIONS_DIR ?? path.join(__dirname, '../data/preguntas')),
);
const checkOnly = drafts || args.includes('--check');
const filters = args.filter((a) => !a.startsWith('--')).map((a) => a.toLowerCase());

if (!existsSync(QUESTIONS_DIR)) mkdirSync(QUESTIONS_DIR, { recursive: true });
const files = readdirSync(QUESTIONS_DIR)
  .filter((f) => f.toLowerCase().endsWith('.txt'))
  .filter((f) => !filters.length || filters.some((x) => f.toLowerCase().includes(x)))
  .sort();

if (!files.length) {
  console.log(`No hay archivos .txt en ${QUESTIONS_DIR}${filters.length ? ` que coincidan con "${filters.join(', ')}"` : ''}.`);
  console.log('Tip: npm run db:export crea un archivo por cada pregunta que ya está en la base.');
  process.exit(0);
}

const db = openDb();
// Corre con el server andando (npm start importa después de abrir): si el server está escribiendo
// (métricas, sugerencias), esperar en vez de fallar.
db.exec('PRAGMA busy_timeout = 20000;');
const bySource = db.prepare('SELECT id FROM questions WHERE source = ?');
const byPrompt = db.prepare('SELECT id, source FROM questions WHERE prompt = ?');
const insertQ = db.prepare(
  'INSERT INTO questions (category, prompt, active, source, image, image_credit) VALUES (?, ?, ?, ?, ?, ?)',
);
const updateQ = db.prepare(
  'UPDATE questions SET category = ?, prompt = ?, active = ?, source = ?, image = ?, image_credit = ? WHERE id = ?',
);
const usedImages = new Set();
const clearA = db.prepare('DELETE FROM answers WHERE question_id = ?');
const insertA = db.prepare('INSERT INTO answers (question_id, answer, aliases, points) VALUES (?, ?, ?, ?)');

let ok = 0;
let failed = 0;
console.log(`${checkOnly ? 'Revisando' : 'Importando'} ${files.length} archivo(s) de ${QUESTIONS_DIR}\n`);

// Categorías: "Musica", "música " y "Música" son la misma. Se agrupan sin tildes ni mayúsculas
// y se usa la forma más repetida (con empate, la que tiene tildes).
const parsedFiles = files.map((file) => [file, parseQuestionFile(readFileSync(path.join(QUESTIONS_DIR, file), 'utf8'))]);
const categoryKey = (c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
const spellings = new Map(); // clave -> Map(forma -> veces)
for (const [, { meta }] of parsedFiles) {
  const c = meta.category?.replace(/\s+/g, ' ').trim();
  if (!c) continue;
  const forms = spellings.get(categoryKey(c)) ?? new Map();
  forms.set(c, (forms.get(c) ?? 0) + 1);
  spellings.set(categoryKey(c), forms);
}
const nonAscii = (s) => [...s].filter((ch) => ch > '\x7f').length;
const canonicalCategory = new Map(
  [...spellings].map(([key, forms]) => [key, [...forms].sort((a, b) => b[1] - a[1] || nonAscii(b[0]) - nonAscii(a[0]))[0][0]]),
);

for (const [file, parsed] of parsedFiles) {
  const { meta, answers, errors, warnings, autoAliases } = parsed;
  if (meta.category) {
    const canonical = canonicalCategory.get(categoryKey(meta.category));
    if (canonical !== meta.category) {
      warnings.unshift(`categoría "${meta.category}" se carga como "${canonical}"`);
      meta.category = canonical;
    }
  }

  // Foto opcional: se achica y se guarda en server/data/imagenes/web/.
  // Categoría Foto: la foto ES la pregunta ("Nombrá una persona de esta foto"), así que es
  // obligatoria y va en alta (se mira con zoom). La consigna, como en todas, no se puede repetir.
  const isPhoto = meta.category === PHOTO_CATEGORY;
  if (isPhoto && !meta.image) errors.push(`las preguntas de la categoría ${PHOTO_CATEGORY} necesitan "imagen:"`);
  let imageName = null;
  let imageNote = null;
  if (meta.image) {
    const img = await prepareImage(meta.image, { checkOnly, ...(isPhoto && { width: PHOTO_WIDTH, quality: PHOTO_QUALITY }) });
    if (img.error) errors.push(img.error);
    if (img.warning) warnings.unshift(img.warning);
    imageName = img.name;
    imageNote = img.note ?? null;
    if (imageName) usedImages.add(imageName);
    // "credito:" escrito a mano manda; si no, el que trae Commons.
    meta.imageCredit ||= img.credit ?? null;
    // En Foto muchas imágenes son de redes sin autor conocido: ahí el crédito es opcional.
    if (imageName && !meta.imageCredit && !isPhoto) warnings.unshift('tiene foto pero no "credito:" (autor y licencia de la foto)');
  }
  if (drafts && meta.prompt) {
    const existing = byPrompt.get(meta.prompt);
    if (existing) errors.push(`ya hay una pregunta con esta consigna en el juego (${existing.source ?? `#${existing.id}`})`);
  }
  const tiers = summarize(answers);

  if (errors.length) {
    failed++;
    console.log(`✖ ${file}`);
    for (const e of errors) console.log(`    ${e}`);
    for (const w of warnings) console.log(`    ⚠ ${w}`);
    continue;
  }

  let status = checkOnly ? 'ok' : '';
  if (!checkOnly) {
    try {
      db.exec('BEGIN IMMEDIATE');
      let id = bySource.get(file)?.id;
      if (!id) {
        // Misma consigna en la base: si su archivo ya no existe es un archivo renombrado y se
        // reusa la pregunta (conserva sus estadísticas). Si existe, la consigna está repetida.
        const adopt = byPrompt.get(meta.prompt);
        const renamed = adopt?.source && !existsSync(path.join(QUESTIONS_DIR, adopt.source));
        if (adopt?.source && adopt.source !== file && !renamed) {
          throw new Error(`la consigna ya está en uso por ${adopt.source} (las consignas no se pueden repetir)`);
        }
        id = adopt?.id;
      }
      if (id) {
        updateQ.run(meta.category, meta.prompt, meta.active ? 1 : 0, file, imageName, meta.imageCredit, id);
        status = 'actualizada';
      } else {
        id = Number(insertQ.run(meta.category, meta.prompt, meta.active ? 1 : 0, file, imageName, meta.imageCredit).lastInsertRowid);
        status = 'nueva';
      }
      clearA.run(id);
      for (const a of answers) insertA.run(id, a.answer, a.aliases.length ? a.aliases.join('|') : null, a.points);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      failed++;
      console.log(`✖ ${file}\n    ${err.message}`);
      continue;
    }
  }

  ok++;
  const extra = [meta.active ? null : 'INACTIVA', imageName ? 'con foto' : null, autoAliases ? `+${autoAliases} alias por apellido` : null].filter(Boolean).join(' · ');
  console.log(`✔ ${file} — ${status} · ${answers.length} respuestas (${tiers})${extra ? ` · ${extra}` : ''}`);
  if (imageNote) console.log(`    ${imageNote}`);
  for (const w of warnings.slice(0, 15)) console.log(`    ⚠ ${w}`);
  if (warnings.length > 15) console.log(`    ⚠ …y ${warnings.length - 15} avisos más`);
}

// Preguntas cuyo archivo se borró: se desactivan (no se eliminan, así se conservan sus estadísticas).
const all = new Set(readdirSync(QUESTIONS_DIR));
const orphans = db
  .prepare('SELECT id, prompt, source FROM questions WHERE source IS NOT NULL AND active = 1')
  .all()
  .filter((q) => !all.has(q.source));
if (orphans.length && !filters.length && !drafts) {
  const deactivate = db.prepare('UPDATE questions SET active = 0 WHERE id = ?');
  console.log(`\nPreguntas cuyo archivo ya no existe (${checkOnly ? 'se desactivarían' : 'desactivadas'}):`);
  for (const q of orphans) {
    if (!checkOnly) deactivate.run(q.id);
    console.log(`    #${q.id} ${q.prompt}  (${q.source})`);
  }
}

// Fotos viejas de web/ que ya no usa ninguna pregunta (solo con una corrida completa y sin errores).
if (!checkOnly && !filters.length && !failed) {
  for (const f of pruneImages(usedImages)) console.log(`\nFoto que ya no usa ninguna pregunta, borrada de imagenes/web: ${f}`);
}

console.log(`\n${ok} ok · ${failed} con errores${checkOnly ? ' · modo --check: no se escribió nada' : ` · base: ${DB_PATH}`}`);
db.close();
process.exitCode = failed ? 1 : 0;

function summarize(answers) {
  const count = new Map();
  for (const a of answers) count.set(a.points, (count.get(a.points) ?? 0) + 1);
  return [...count.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([p, n]) => `${p}:${n}`)
    .join(' ');
}
