import { fileTag, opensInBrowser } from '../../api/taskPages';

/**
 * A handed-in file. A PDF, picture or video opens in a new tab; a
 * spreadsheet, document, deck or ZIP is saved under the name it was sent with.
 */
export default function FileLink({ url, name, className }: { url: string; name: string | null; className?: string }) {
  const opens = opensInBrowser(url);
  return (
    <a
      href={opens || !name ? url : `${url}?name=${encodeURIComponent(name)}`}
      target={opens ? '_blank' : undefined}
      rel="noreferrer"
      className={className}
      download={opens ? undefined : (name ?? '')}
      title={opens ? 'Opens in a new tab' : 'Downloads the file'}
    >
      {fileTag(url)} file: {name ?? 'attached'} {opens ? '↗' : '↓'}
    </a>
  );
}
