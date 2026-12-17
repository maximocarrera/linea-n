import { useState } from 'react';
import { Megaphone, RefreshCw, X } from 'lucide-react';
import { NEWS } from '../news';
import { useServerDown } from '../lib/serverStatus';
import { local } from '../lib/storage';

const CLOSED_KEY = 'linean:noticias-cerradas';

/**
 * Barra de arriba. Si el servidor no responde (deploy): aviso de actualización en cualquier
 * pantalla. Si no, en la portada: cartel corrido con las noticias. Se puede cerrar; una noticia
 * nueva lo vuelve a abrir.
 */
export default function AnnouncementBar({ showNews }) {
  const down = useServerDown();
  if (down) return <UpdatingNotice />;
  return showNews ? <NewsBar /> : null;
}

function UpdatingNotice() {
  return (
    <div
      role="status"
      className="sticky top-2 z-40 flex min-h-12 items-center gap-3 border-2 border-tunnel bg-signal px-4 py-2 text-sm font-bold text-tunnel shadow-[4px_4px_0_0_#000] motion-safe:animate-fade-in"
    >
      <RefreshCw aria-hidden className="size-5 shrink-0 motion-safe:animate-spin" strokeWidth={2.5} />
      <p>
        Estamos actualizando las respuestas. <span className="font-medium">Volvemos en unos segundos, no cierres la página.</span>
      </p>
    </div>
  );
}

// Color de marca al pasar el mouse, según adónde lleva el link.
const linkHover = (href) =>
  href.includes('twitch.tv') ? 'hover:text-[#a970ff] focus-visible:text-[#a970ff]' : href.includes('kick.com') ? 'hover:text-[#53fc18] focus-visible:text-[#53fc18]' : 'hover:text-signal';

/** Una pasada del cartel: todas las noticias seguidas. `copy` = la repetición para el loop. */
function NewsRun({ items, copy = false }) {
  return (
    <div className="flex shrink-0 items-center" aria-hidden={copy || undefined}>
      {items.map((item) => (
        <p key={item.id} className="flex shrink-0 items-center whitespace-nowrap">
          <span className="mr-2 font-bold text-signal uppercase">{item.tag}</span>
          <span className="text-chalk">{item.text}</span>
          {item.links?.map((l, i) => (
            <span key={l.href} className="whitespace-pre">
              {i === 0 ? ' ' : i === item.links.length - 1 ? ' y ' : ', '}
              <a
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                tabIndex={copy ? -1 : undefined}
                className={`inline-flex min-h-12 items-center font-bold text-chalk transition-colors ${linkHover(l.href)}`}
              >
                {l.text}
              </a>
            </span>
          ))}
          <span aria-hidden className="mx-6 size-2 shrink-0 rotate-45 bg-signal" />
        </p>
      ))}
    </div>
  );
}

function NewsBar() {
  const [closed, setClosed] = useState(() => local.get(CLOSED_KEY, []));
  const items = NEWS.filter((n) => !closed.includes(n.id));
  if (!items.length) return null;

  // Misma velocidad sin importar cuánto texto haya (~70 px/s).
  const chars = items.reduce((n, it) => n + it.tag.length + it.text.length + (it.links ?? []).reduce((m, l) => m + l.text.length + 2, 0) + 8, 0);
  const seconds = Math.max(20, Math.round((chars * 8) / 70));

  const close = () => {
    const next = [...new Set([...closed, ...NEWS.map((n) => n.id)])];
    local.set(CLOSED_KEY, next);
    setClosed(next);
  };

  return (
    <aside aria-label="Novedades" className="flex items-stretch border-2 border-rail bg-platform text-sm">
      <span className="hidden shrink-0 items-center gap-2 border-r-2 border-rail bg-sign px-3 font-mono text-xs font-bold tracking-widest text-signal uppercase sm:flex">
        <Megaphone aria-hidden className="size-4" />
        Novedades
      </span>
      {/* Cartel corrido: solo transform (GPU), se frena con el mouse, el dedo apoyado o el foco del teclado. */}
      <div className="marquee news-marquee min-w-0 flex-1 overflow-hidden">
        <div className="marquee-track flex w-max" style={{ '--marquee-dur': `${seconds}s` }}>
          <NewsRun items={items} />
          <NewsRun items={items} copy />
        </div>
      </div>
      <button
        type="button"
        onClick={close}
        aria-label="Cerrar novedades"
        className="flex min-h-12 w-12 shrink-0 items-center justify-center border-l-2 border-rail text-mute hover:text-chalk"
      >
        <X aria-hidden className="size-5" />
      </button>
    </aside>
  );
}
