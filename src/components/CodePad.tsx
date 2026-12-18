import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ApiError } from '../api/client';
import { LANGUAGES, type Pad, type PadCalls } from '../api/codePads';
import './code-pad.css';

/**
 * Keeps one pad in step with the server: asks for changes about once a
 * second, sends this side's typing shortly after it happens, and takes the
 * newer code whenever a change of ours arrives too late.
 */
export function usePad(id: string | null, calls: PadCalls) {
  const [pad, setPad] = useState<Pad | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<'saved' | 'sending' | 'offline'>('saved');
  const version = useRef(0);
  const local = useRef('');
  const dirty = useRef(false);
  const sending = useRef(false);
  const language = useRef<string | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const take = useCallback((p: Pad) => {
    version.current = p.version;
    local.current = p.code;
    setCode(p.code);
    setPad(p);
  }, []);

  const send = useCallback(async () => {
    if (!id || sending.current || !dirty.current) return;
    sending.current = true;
    dirty.current = false;
    const sent = local.current;
    setState('sending');
    try {
      const r = await calls.write(id, sent, version.current, language.current);
      language.current = undefined;
      if (r.saved) {
        version.current = r.pad.version;
        setPad({ ...r.pad, code: local.current });
        // Typed more while it was on its way: send that too.
        if (local.current !== sent) dirty.current = true;
      } else {
        // The other side was first: theirs is the code now.
        take(r.pad);
        dirty.current = false;
      }
      setState('saved');
    } catch (e) {
      dirty.current = true;
      setState('offline');
      if (e instanceof ApiError && e.status !== 0) setError(e.message);
    } finally {
      sending.current = false;
      if (dirty.current) timer.current = setTimeout(() => void send(), 300);
    }
  }, [id, calls, take]);

  // First read, then a look for changes about once a second.
  useEffect(() => {
    if (!id) return;
    let live = true;
    calls
      .read(id)
      .then((p) => live && 'code' in p && take(p))
      .catch((e) => live && setError(e instanceof ApiError ? e.message : 'The coding pad could not load.'));
    const poll = setInterval(async () => {
      if (dirty.current || sending.current) return;
      try {
        const p = await calls.read(id, version.current);
        if (!live || dirty.current || sending.current) return;
        if ('unchanged' in p) setPad((x) => (x ? { ...x, pen: p.pen, closedAt: p.closedAt } : x));
        else take(p);
        setState('saved');
      } catch {
        setState('offline');
      }
    }, 1000);
    return () => {
      live = false;
      clearInterval(poll);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [id, calls, take]);

  const type = useCallback(
    (next: string) => {
      local.current = next;
      setCode(next);
      dirty.current = true;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void send(), 350);
    },
    [send],
  );

  /** The interviewer changes the language: sent with the next change, or now. */
  const setLanguage = useCallback(
    (lang: string) => {
      language.current = lang;
      setPad((x) => (x ? { ...x, language: lang } : x));
      dirty.current = true;
      void send();
    },
    [send],
  );

  return { pad, code, type, setLanguage, take, error, state };
}

/**
 * A code box: line numbers, Tab and Shift+Tab to indent, and Enter keeps the
 * indent of the line above. Plain text - the code is read, not run.
 */
export function CodeEditor({
  value,
  onChange,
  language,
  readOnly,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  language: string;
  readOnly: boolean;
  label: string;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLDivElement>(null);
  const indent = ' '.repeat(LANGUAGES.find((l) => l.key === language)?.indent ?? 4);
  const lines = value.split('\n').length;

  /** Replace the selection's text and put the cursor where it belongs. */
  const edit = (next: string, start: number, end: number) => {
    onChange(next);
    requestAnimationFrame(() => {
      const t = box.current;
      if (t) {
        t.selectionStart = start;
        t.selectionEnd = end;
      }
    });
  };

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (readOnly) return;
    const t = e.currentTarget;
    const { selectionStart: s, selectionEnd: en } = t;
    if (e.key === 'Tab') {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', s - 1) + 1;
      if (s === en && !e.shiftKey) {
        edit(value.slice(0, s) + indent + value.slice(en), s + indent.length, s + indent.length);
        return;
      }
      // Several lines: indent or outdent each.
      const block = value.slice(lineStart, en);
      const changed = block
        .split('\n')
        .map((l) => (e.shiftKey ? l.replace(new RegExp(`^ {1,${indent.length}}`), '') : indent + l))
        .join('\n');
      const first = e.shiftKey ? Math.max(lineStart, s - (block.length - block.trimStart().length > 0 ? Math.min(indent.length, block.length - block.replace(/^ +/, '').length) : 0)) : s + indent.length;
      edit(value.slice(0, lineStart) + changed + value.slice(en), first, lineStart + changed.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', s - 1) + 1;
      const line = value.slice(lineStart, s);
      let lead = line.match(/^ */)![0];
      // After an opening line, one step further in.
      if (/[:{([]\s*$/.test(line)) lead += indent;
      const ins = `\n${lead}`;
      edit(value.slice(0, s) + ins + value.slice(en), s + ins.length, s + ins.length);
    }
  }

  return (
    <div className={`pad-editor ${readOnly ? 'is-locked' : ''}`}>
      <div className="pad-gutter" ref={gutter} aria-hidden="true">
        {Array.from({ length: lines }, (_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <textarea
        ref={box}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKey}
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
        }}
        readOnly={readOnly}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        wrap="off"
        aria-label={label}
      />
    </div>
  );
}

/** One line on how the pad is doing: who is typing, and whether this side's code reached the server. */
export function PadStatus({ pad, state, them }: { pad: Pad; state: 'saved' | 'sending' | 'offline'; them: string }) {
  if (pad.closedAt) return <span className="pad-state">Ended. This is the code as it was.</span>;
  return (
    <span className={`pad-state ${state === 'offline' ? 'is-off' : ''}`} role="status">
      {pad.pen === 'them' ? `${them} is typing…` : state === 'offline' ? 'Connection lost, retrying' : state === 'sending' ? 'Sending…' : 'Up to date'}
    </span>
  );
}
