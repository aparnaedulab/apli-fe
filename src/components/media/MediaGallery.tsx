import { useEffect, useState } from 'react';
import type { MediaItem } from '../../api/companyApp';
import { embedUrl } from '../../lib/video';
import './media.css';

/**
 * Pictures and videos as a student sees them. Videos play in place, each
 * with its explanation beside it; pictures sit in a grid and open full size.
 */
export default function MediaGallery({ items, title, compact = false }: { items: MediaItem[]; title?: string; compact?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  const videos = items.map((m, i) => ({ m, i })).filter((x) => x.m.kind === 'video');
  const pictures = items.map((m, i) => ({ m, i })).filter((x) => x.m.kind === 'image');

  useEffect(() => {
    if (open === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);

  if (!items.length) return null;

  return (
    <section className={`md-gal ${compact ? 'is-compact' : ''}`} aria-label={title ?? 'Pictures and videos'}>
      {title && <h3 className="md-gal-h">{title}</h3>}

      {videos.map(({ m, i }) => (
        <figure key={i} className={`md-video ${m.caption ? 'has-caption' : ''}`}>
          <div className="md-frame">
            {embedUrl(m.url) ? (
              <iframe src={embedUrl(m.url)!} title={m.caption ? m.caption.slice(0, 80) : 'Video'} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
            ) : (
              <video src={m.url} controls preload="metadata" playsInline />
            )}
          </div>
          {m.caption && <figcaption>{m.caption}</figcaption>}
        </figure>
      ))}

      {pictures.length > 0 && (
        <ul className="md-grid">
          {pictures.map(({ m, i }) => (
            <li key={i}>
              <button type="button" className="md-pic" onClick={() => setOpen(i)} aria-label={m.caption ? `Open picture: ${m.caption}` : 'Open picture'}>
                <img src={m.url} alt={m.caption ?? ''} loading="lazy" />
              </button>
              {m.caption && <small>{m.caption}</small>}
            </li>
          ))}
        </ul>
      )}

      {open !== null && items[open] && (
        <div className="md-zoom" role="dialog" aria-modal="true" aria-label="Picture" onClick={() => setOpen(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            <img src={items[open]!.url} alt={items[open]!.caption ?? ''} />
            {items[open]!.caption && <figcaption>{items[open]!.caption}</figcaption>}
            <button type="button" className="md-zoom-x" onClick={() => setOpen(null)} aria-label="Close">
              ×
            </button>
          </figure>
        </div>
      )}
    </section>
  );
}
