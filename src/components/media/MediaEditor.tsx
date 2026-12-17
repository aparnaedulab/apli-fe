import { useState } from 'react';
import { ApiError } from '../../api/client';
import { companyAppApi, type MediaItem } from '../../api/companyApp';
import { embedUrl } from '../../lib/video';
import './media.css';

const IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif';
const VIDEO_TYPES = 'video/mp4,video/webm,video/quicktime';
const IMAGE_MAX_MB = 4;
const VIDEO_MAX_MB = 50;

/**
 * Pictures and videos, in order, each with a caption - for a simulation, or
 * the ones that explain one task. Pictures are uploaded; a video is uploaded
 * or pasted as a YouTube or Vimeo link. Nothing is kept until the simulation
 * is saved.
 */
export default function MediaEditor({
  items,
  onChange,
  max,
  editable = true,
  captionLabel = 'Caption',
  captionPlaceholder = 'Optional: what this shows',
  error,
}: {
  items: MediaItem[];
  onChange: (items: MediaItem[]) => void;
  max: number;
  editable?: boolean;
  captionLabel?: string;
  captionPlaceholder?: string;
  error?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const [linking, setLinking] = useState(false);
  const room = max - items.length;

  function set(i: number, patch: Partial<MediaItem>) {
    onChange(items.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  }
  function move(i: number, by: -1 | 1) {
    const next = [...items];
    const [m] = next.splice(i, 1);
    next.splice(i + by, 0, m!);
    onChange(next);
  }

  async function upload(kind: 'image' | 'video', files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, room);
    const limit = (kind === 'video' ? VIDEO_MAX_MB : IMAGE_MAX_MB) * 1024 * 1024;
    const tooBig = list.find((f) => f.size > limit);
    if (tooBig) {
      setProblem(`${tooBig.name} is too large. Keep ${kind === 'video' ? 'a video' : 'a picture'} under ${kind === 'video' ? VIDEO_MAX_MB : IMAGE_MAX_MB} MB.`);
      return;
    }
    setProblem(null);
    const added: MediaItem[] = [];
    try {
      for (const [n, f] of list.entries()) {
        setBusy(kind === 'video' ? `Uploading the video… (${Math.round(f.size / 1024 / 1024)} MB)` : `Uploading picture ${n + 1} of ${list.length}…`);
        added.push({ kind, url: await companyAppApi.uploadMedia(kind, f), caption: '' });
      }
    } catch (e) {
      setProblem(e instanceof ApiError ? e.message : 'Could not upload that. Check your connection and try again.');
    } finally {
      if (added.length) onChange([...items, ...added]);
      setBusy(null);
    }
  }

  function addLink() {
    const url = link.trim();
    if (!embedUrl(url)) {
      setProblem('Paste a YouTube or Vimeo link, like https://www.youtube.com/watch?v=…');
      return;
    }
    setProblem(null);
    onChange([...items, { kind: 'video', url, caption: '' }]);
    setLink('');
    setLinking(false);
  }

  return (
    <div className="md-ed">
      {items.length > 0 && (
        <ol className="md-list">
          {items.map((m, i) => (
            <li key={`${m.url}-${i}`} className="md-item">
              <div className="md-thumb">
                <MediaThumb item={m} />
              </div>
              <div className="md-body">
                <span className="md-kind">
                  {m.kind === 'image' ? 'Picture' : embedUrl(m.url) ? 'Video link' : 'Uploaded video'} {i + 1}
                </span>
                <label className="md-cap">
                  <span>{captionLabel}</span>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={m.caption ?? ''}
                    disabled={!editable}
                    placeholder={captionPlaceholder}
                    onChange={(e) => set(i, { caption: e.target.value })}
                  />
                </label>
              </div>
              {editable && (
                <div className="md-tools">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} title="Move earlier" aria-label={`Move item ${i + 1} earlier`}>
                    ↑
                  </button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} title="Move later" aria-label={`Move item ${i + 1} later`}>
                    ↓
                  </button>
                  <button type="button" className="is-danger" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label={`Remove item ${i + 1}`}>
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {editable && room > 0 && (
        <div className="md-add">
          <label className={`sa-btn is-ghost is-small ${busy ? 'is-disabled' : ''}`}>
            + Pictures
            <input type="file" accept={IMAGE_TYPES} multiple hidden disabled={Boolean(busy)} onChange={(e) => { void upload('image', e.target.files); e.target.value = ''; }} />
          </label>
          <label className={`sa-btn is-ghost is-small ${busy ? 'is-disabled' : ''}`}>
            + Upload a video
            <input type="file" accept={VIDEO_TYPES} hidden disabled={Boolean(busy)} onChange={(e) => { void upload('video', e.target.files); e.target.value = ''; }} />
          </label>
          {linking ? (
            <span className="md-link">
              <input
                type="url"
                value={link}
                autoFocus
                aria-label="YouTube or Vimeo link"
                placeholder="https://www.youtube.com/watch?v=…"
                onChange={(e) => setLink(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addLink();
                  }
                  if (e.key === 'Escape') setLinking(false);
                }}
              />
              <button type="button" className="sa-btn is-small" onClick={addLink}>
                Add
              </button>
              <button type="button" className="sa-quiet" onClick={() => { setLinking(false); setLink(''); }}>
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" className="sa-btn is-ghost is-small" disabled={Boolean(busy)} onClick={() => setLinking(true)}>
              + Video link
            </button>
          )}
          <span className="md-note">
            {items.length} of {max} · pictures up to {IMAGE_MAX_MB} MB, videos up to {VIDEO_MAX_MB} MB (MP4, WebM, MOV) or a YouTube/Vimeo link
          </span>
        </div>
      )}
      {editable && room <= 0 && <p className="md-note">That is the most there can be ({max}). Remove one to add another.</p>}
      {busy && (
        <p className="md-busy" role="status">
          {busy}
        </p>
      )}
      {(problem || error) && <em className="ce-error">{problem ?? error}</em>}
    </div>
  );
}

/** A small look at one item: the picture, the video's first frame, or the player. */
function MediaThumb({ item }: { item: MediaItem }) {
  if (item.kind === 'image') return <img src={item.url} alt="" loading="lazy" />;
  const embed = embedUrl(item.url);
  if (embed) return <iframe src={embed} title="Video" loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen />;
  return <video src={item.url} preload="metadata" controls muted />;
}
