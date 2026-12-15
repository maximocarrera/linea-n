import { useState } from 'react';
import { ArrowUpRight, Play } from 'lucide-react';
import { SOCIALS } from '@linean/shared';
import { track } from '../../lib/analytics';

const TIKTOK = SOCIALS.find((s) => s.key === 'tiktok');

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

/**
 * Panel de redes: links a TikTok, Instagram y X con el pedido de apoyo, y los últimos
 * clips de TikTok. El embed de TikTok carga un script y cookies de TikTok, así que
 * solo se carga cuando la persona toca "Ver los clips" (y la portada sigue liviana).
 */
export default function SocialPanel() {
  return (
    <section aria-labelledby="redes-title" className="slab bg-sign">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-rail px-5 py-3">
        <h2 id="redes-title" className="label-caps !text-chalk">Seguí el recorrido en redes</h2>
        <span className="font-mono text-xs text-mute">@lineanicho</span>
      </header>
      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8">
        <div className="grid content-start gap-4">
          <p className="max-w-[52ch] text-lg leading-snug">
            Somos un proyecto chico: <strong className="text-signal">un like, una respuesta o un retuit ayudan muchísimo</strong> a que Línea N llegue a más gente.
          </p>
          <ul className="grid gap-3">
            {SOCIALS.map((s) => (
              <li key={s.key}>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => track('red_social', { red: s.key })}
                  className="focus-ring group flex min-h-16 items-center gap-4 border-2 border-rail bg-platform px-4 py-2 transition-colors hover:border-signal"
                >
                  <span className="grid size-11 shrink-0 place-items-center bg-chalk text-tunnel">
                    <BrandIcon name={s.key} className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">
                      {s.name} <span className="font-mono text-sm font-medium text-mute">{s.handle}</span>
                    </span>
                    <span className="block text-sm text-mute">{s.ask}</span>
                  </span>
                  <ArrowUpRight className="size-5 shrink-0 text-mute transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-signal" aria-hidden />
                  <span className="sr-only">(abre {s.name} en otra pestaña)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <TikTokClips />
      </div>
    </section>
  );
}

/** Últimos clips del perfil de TikTok (embed oficial de creador), a pedido. */
function TikTokClips() {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          track('tiktok_clips');
        }}
        className="focus-ring group grid min-h-56 place-items-center gap-3 border-2 border-dashed border-rail bg-platform p-6 text-center transition-colors hover:border-signal"
      >
        <span className="grid size-16 place-items-center rounded-full bg-signal text-tunnel shadow-[4px_4px_0_0_#000] transition-transform duration-200 group-hover:scale-105">
          <Play className="size-8 translate-x-0.5" fill="currentColor" aria-hidden />
        </span>
        <span className="grid gap-1">
          <span className="text-lg font-bold uppercase">Ver los últimos clips</span>
          <span className="text-sm text-mute">Se cargan desde TikTok al tocar</span>
        </span>
      </button>
    );
  }

  return (
    <div className="min-h-56 overflow-hidden bg-chalk">
      <TikTokEmbed />
    </div>
  );
}

function TikTokEmbed() {
  // El script de TikTok busca los <blockquote class="tiktok-embed"> y los reemplaza por el reproductor.
  const ref = (node) => {
    if (!node || node.dataset.loaded) return;
    node.dataset.loaded = '1';
    const s = document.createElement('script');
    s.src = 'https://www.tiktok.com/embed.js';
    s.async = true;
    node.appendChild(s);
  };
  return (
    <div ref={ref}>
      <blockquote className="tiktok-embed" cite={TIKTOK.url} data-unique-id="lineanicho" data-embed-type="creator" style={{ maxWidth: 780, minWidth: 288, margin: 0 }}>
        <section>
          <a target="_blank" rel="noopener noreferrer" href={TIKTOK.url}>
            {TIKTOK.handle} en TikTok
          </a>
        </section>
      </blockquote>
    </div>
  );
}
