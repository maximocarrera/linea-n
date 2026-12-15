import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, Play, Volume2, VolumeX } from 'lucide-react';
import { SOCIALS } from '@linean/shared';
import { track } from '../../lib/analytics';

// Reels, en orden (el primero es el insignia). Cada uno: video comprimido (≤540 px de ancho)
// y portada .webp en client/public/clips/. Nombre nuevo para un video nuevo = sin caché vieja.
const CLIPS = [
  { id: 'banzas', src: '/clips/clip-banzas.mp4', poster: '/clips/clip-banzas.webp', alt: 'Reel de Línea N: "Nombrá un músculo del cuerpo humano"' },
  { id: '1210', src: '/clips/clip-1210.mp4', poster: '/clips/clip-1210.webp', alt: 'Reel de Línea N: "Nombrá equipos de la Premier League"' },
];

const TIKTOK = SOCIALS.find((s) => s.key === 'tiktok');
// Color de fondo del ícono de cada red (con el logo en blanco o negro, contraste alto).
const BRAND = {
  tiktok: 'bg-black text-white ring-2 ring-[#25f4ee]',
  instagram: 'bg-[linear-gradient(45deg,#f9a825,#e1306c_45%,#833ab4)] text-white',
  x: 'bg-white text-black',
};

/** Logos de las redes en un solo color (lucide no trae marcas). */
export function BrandIcon({ name, className = 'size-6' }) {
  if (name === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
        <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
        <circle cx="12" cy="12" r="4.25" />
        <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (name === 'x') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
        <path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
    </svg>
  );
}

/** Panel de redes: pedido de apoyo bien visible, links grandes y el último clip. */
export default function SocialPanel() {
  return (
    <section aria-labelledby="redes-title" className="relative overflow-hidden border-2 border-signal bg-platform shadow-[8px_8px_0_0_#000]">
      <div className="safety-strip h-2" aria-hidden />
      <div className="grid gap-8 p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-10">
        <div className="grid min-w-0 content-start gap-5">
          <div>
            <p className="label-caps">Andén de redes · @lineanicho</p>
            <h2 id="redes-title" className="mt-2 text-[clamp(2rem,8vw,3.25rem)] leading-[0.9] font-bold tracking-[-0.03em] uppercase">
              Subite al <span className="inline-block -rotate-2 bg-signal px-2 text-tunnel shadow-[4px_4px_0_0_#000]">recorrido</span>
            </h2>
            <p className="mt-4 max-w-[48ch] text-lg leading-snug text-mute">
              Somos un proyecto chico: <strong className="text-chalk">un like, una respuesta o un retuit</strong> nos ayudan muchísimo a llegar a más gente.
            </p>
          </div>

          <ul className="grid gap-3">
            {SOCIALS.map((s) => (
              <li key={s.key}>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => track('red_social', { red: s.key })}
                  className="press group flex min-h-16 items-center gap-4 border-2 border-chalk bg-platform-2 px-3 py-2"
                  style={{ '--press-shadow': '#000' }}
                >
                  <span className={`grid size-12 shrink-0 place-items-center ${BRAND[s.key]}`}>
                    <BrandIcon name={s.key} className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg leading-tight font-bold">
                      {s.name} <span className="font-mono text-sm font-medium text-mute">{s.handle}</span>
                    </span>
                    <span className="block text-sm text-mute">{s.ask}</span>
                  </span>
                  <span className="hidden shrink-0 items-center gap-1 bg-signal px-3 py-2 text-sm font-bold text-tunnel uppercase sm:flex">
                    Seguir <ArrowUpRight className="size-4" aria-hidden />
                  </span>
                  <ArrowUpRight className="size-5 shrink-0 text-signal sm:hidden" aria-hidden />
                  <span className="sr-only">(abre {s.name} en otra pestaña)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>

        <ClipPhone />
      </div>
    </section>
  );
}

/**
 * Para no gastar datos: el video no se baja con la página (preload="none"); al principio
 * solo se ve la portada (14 KB). Arranca solo, sin sonido, cuando el panel aparece en
 * pantalla, salvo con ahorro de datos, conexión lenta o "reducir movimiento": ahí espera
 * a que la persona toque play. Fuera de pantalla se pausa.
 */
function lightMode() {
  const c = navigator.connection;
  const slow = c && (c.saveData || /(^|-)2g|3g/.test(c.effectiveType ?? ''));
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return Boolean(slow || calm);
}

/**
 * Reels uno al lado del otro dentro del teléfono: se desliza de costado (o con las flechas)
 * para saltear, y al terminar uno pasa solo al siguiente (después del último vuelve al primero).
 * Solo se reproduce el que está a la vista; los demás no se bajan hasta que les toca.
 */
function ClipPhone() {
  const box = useRef(null);
  const scroller = useRef(null);
  const videos = useRef([]);
  const activeRef = useRef(0);
  const visible = useRef(false);
  const wantPlay = useRef(false); // reproducción automática permitida, o la persona tocó play
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);

  const pauseAll = () => videos.current.forEach((v) => v && !v.paused && v.pause());
  const playAt = (i) => {
    videos.current.forEach((v, j) => j !== i && v && !v.paused && v.pause());
    const v = videos.current[i];
    if (!v) return;
    v.play().catch(() => setPlaying(false)); // si el navegador no deja, vuelve el botón de play
  };

  const goTo = (i) => {
    const el = scroller.current;
    if (!el) return;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: i * el.clientHeight, behavior: reduce ? 'auto' : 'smooth' });
  };
  const next = () => goTo((activeRef.current + 1) % CLIPS.length);
  const prev = () => goTo((activeRef.current - 1 + CLIPS.length) % CLIPS.length);

  // El reel que quedó centrado después de deslizar pasa a ser el activo.
  const onScroll = () => {
    const el = scroller.current;
    const i = Math.min(CLIPS.length - 1, Math.max(0, Math.round(el.scrollTop / el.clientHeight)));
    if (i === activeRef.current) return;
    activeRef.current = i;
    setActive(i);
    const old = videos.current.find((v, j) => j !== i && v && !v.paused);
    old?.pause();
    if (visible.current && wantPlay.current) playAt(i);
  };

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver !== 'function') return undefined;
    wantPlay.current = !lightMode();
    const io = new IntersectionObserver(
      ([entry]) => {
        visible.current = entry.isIntersecting;
        if (entry.isIntersecting) {
          if (wantPlay.current) playAt(activeRef.current);
        } else pauseAll();
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startByTap = () => {
    wantPlay.current = true;
    playAt(activeRef.current);
    track('clip_play', { clip: CLIPS[activeRef.current].id });
  };
  const togglePause = () => {
    const v = videos.current[activeRef.current];
    if (!v) return;
    if (v.paused) startByTap();
    else {
      wantPlay.current = false;
      v.pause();
    }
  };

  return (
    <figure className="mx-auto grid w-full max-w-[18rem] gap-3 md:w-72" aria-roledescription="carrusel" aria-label="Reels de Línea N">
      {/* Teléfono: marco negro con borde claro; adentro, la pantalla exacta 9:16 (el video entra entero) */}
      <div className="rounded-[2rem] border-2 border-chalk bg-black p-2 shadow-[8px_8px_0_0_#000]">
      <div ref={box} className="relative aspect-[9/16] overflow-hidden rounded-[1.4rem] bg-black">
        {/* Como en el celu: se desliza para arriba y el siguiente reel queda centrado en la pantalla */}
        <div
          ref={scroller}
          onScroll={onScroll}
          className="size-full snap-y snap-mandatory overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {CLIPS.map((clip, i) => (
            <div key={clip.id} className="relative size-full snap-start snap-always" aria-roledescription="reel" aria-label={`${i + 1} de ${CLIPS.length}`}>
              <video
                ref={(el) => (videos.current[i] = el)}
                src={clip.src}
                poster={clip.poster}
                preload="none"
                muted={muted}
                playsInline
                aria-label={clip.alt}
                onClick={togglePause}
                onEnded={() => (CLIPS.length > 1 ? next() : playAt(0))}
                onPlay={() => i === activeRef.current && setPlaying(true)}
                onPause={() => i === activeRef.current && setPlaying(false)}
                className="size-full cursor-pointer bg-black object-contain"
              />
            </div>
          ))}
        </div>

        {!playing && (
          // El velo no tapa los toques: se puede deslizar al siguiente reel aunque esté en pausa.
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-tunnel/30">
            <button
              type="button"
              onClick={startByTap}
              aria-label="Reproducir el reel"
              className="pointer-events-auto grid size-16 cursor-pointer place-items-center rounded-full bg-signal text-tunnel shadow-[4px_4px_0_0_#000]"
            >
              <Play className="size-8 translate-x-0.5" fill="currentColor" aria-hidden />
            </button>
          </div>
        )}
        {playing && (
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            aria-pressed={!muted}
            className="absolute right-2 bottom-2 grid size-12 cursor-pointer place-items-center bg-tunnel/85 text-chalk"
          >
            {muted ? <VolumeX className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
          </button>
        )}
      </div>
      </div>

      {CLIPS.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={prev} aria-label="Reel anterior" className="icon-btn">
            <ChevronUp className="size-6" aria-hidden />
          </button>
          <div className="flex items-center gap-2" aria-hidden>
            {CLIPS.map((clip, i) => (
              <span key={clip.id} className={`h-2 ${i === active ? 'w-6 bg-signal' : 'w-2 bg-rail'}`} />
            ))}
          </div>
          <button type="button" onClick={next} aria-label="Reel siguiente" className="icon-btn">
            <ChevronDown className="size-6" aria-hidden />
          </button>
        </div>
      )}
      <p className="text-center text-sm text-mute">Deslizá para arriba para ver el siguiente</p>

      <figcaption className="text-center">
        <a
          href={TIKTOK.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('red_social', { red: 'tiktok', desde: 'clip' })}
          className="focus-ring inline-flex min-h-12 items-center gap-2 font-bold text-signal underline-offset-4 hover:underline"
        >
          <BrandIcon name="tiktok" className="size-4" /> Ver más clips en TikTok
          <ArrowUpRight className="size-4" aria-hidden />
        </a>
      </figcaption>
    </figure>
  );
}
