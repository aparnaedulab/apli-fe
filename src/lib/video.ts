/**
 * A YouTube or Vimeo link, as an address the page can play inline.
 *
 * YouTube plays from its no-cookie domain, so watching a lesson does not set
 * advertising cookies. Anything else gives null, and the screen offers the
 * link to open instead.
 */
export function embedUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  const clean = (id: string | null | undefined) => (id && /^[\w-]{6,20}$/.test(id) ? id : null);

  if (host === 'youtu.be') {
    const id = clean(u.pathname.slice(1));
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === 'youtube.com') {
    const id = clean(u.searchParams.get('v') ?? u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1]);
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = u.pathname.match(/(\d{5,12})/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}?dnt=1` : null;
  }
  return null;
}
