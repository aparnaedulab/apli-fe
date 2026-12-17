import { useCallback, useEffect, useMemo, useRef } from 'react';

/**
 * What the screen notes while a student answers a test - any test: a mock,
 * the starting test, a Learn check, a simulation's quick check. Sent with
 * the answers; the server marks the go and reads the two together.
 *
 * Time counts only while the page is in view; time away is counted on its
 * own. It describes how a go went, for the student and their admins. It
 * never changes a score.
 */

export type ProctorEvent = 'TAB_HIDDEN' | 'WINDOW_LEFT' | 'FULLSCREEN_EXIT' | 'PASTE' | 'COPY';

/** What proctoring noted, on a proctored test. Leaving the tab is `away`; this is the rest. */
export interface Proctor {
  fullscreen: boolean;
  fullscreenExits: number;
  windowLeaves: number;
  pastes: number;
  copies: number;
  events: { kind: ProctorEvent; at: number }[];
}

export interface Trace {
  ms: number;
  away: { count: number; ms: number };
  proctor?: Proctor;
  endedBy: 'SUBMIT' | 'TIMEOUT';
  questions: Record<string, { ms: number; visits: number; changes: number; skipped: boolean; first: number | number[] | null }>;
}

type QState = { ms: number; visits: number; changes: number; skipped: boolean; first: number | number[] | null; last: string | null; answered: boolean };

interface State {
  /** Time in view, all told. */
  total: number;
  /** Time in view not yet given to a question. */
  pending: number;
  /** When the current stretch in view began; null while away. */
  since: number | null;
  hiddenAt: number | null;
  away: { count: number; ms: number };
  current: string | null;
  questions: Record<string, QState>;
  started: number;
  proctor: Proctor;
}

const noProctor = (): Proctor => ({ fullscreen: false, fullscreenExits: 0, windowLeaves: 0, pastes: 0, copies: 0, events: [] });
const fresh = (): State => ({
  total: 0,
  pending: 0,
  since: Date.now(),
  hiddenAt: null,
  away: { count: 0, ms: 0 },
  current: null,
  questions: {},
  started: Date.now(),
  proctor: noProctor(),
});
const MAX = 6 * 60 * 60 * 1000;
const clamp = (n: number) => Math.max(0, Math.min(MAX, Math.round(n)));

/**
 * `paged`: one question on screen at a time - time goes to the question in
 * view (call `focus` when it changes). Otherwise every question is on one
 * page, and the time since the last answer goes to the question answered.
 *
 * `storageKey` keeps the notes in the tab, so a refresh mid-test loses nothing.
 */
export function useTestTrace({ paged, storageKey, proctored = false }: { paged: boolean; storageKey?: string; proctored?: boolean }) {
  const s = useRef<State | null>(null);
  if (s.current === null) {
    let restored: State | null = null;
    try {
      restored = storageKey ? (JSON.parse(sessionStorage.getItem(storageKey) || 'null') as State | null) : null;
    } catch {
      restored = null;
    }
    // Time between leaving and coming back to the tab is not counted as answering.
    s.current = restored
      ? { ...restored, since: Date.now(), hiddenAt: null, started: restored.started ?? Date.now(), proctor: restored.proctor ?? noProctor() }
      : fresh();
  }

  const save = useCallback(() => {
    if (storageKey) sessionStorage.setItem(storageKey, JSON.stringify(s.current));
  }, [storageKey]);

  /** Bank the stretch in view so far. */
  const bank = () => {
    const st = s.current!;
    if (st.since !== null) {
      const d = Date.now() - st.since;
      st.total += d;
      st.pending += d;
      st.since = Date.now();
    }
  };

  const q = (id: string) => (s.current!.questions[id] ??= { ms: 0, visits: 0, changes: 0, skipped: false, first: null, last: null, answered: false });

  const giveTo = (id: string | null) => {
    bank();
    const st = s.current!;
    if (id) q(id).ms += st.pending;
    st.pending = 0;
  };

  useEffect(() => {
    const onVisibility = () => {
      const st = s.current!;
      if (document.hidden) {
        bank();
        st.since = null;
        st.hiddenAt = Date.now();
      } else if (st.hiddenAt !== null) {
        st.away.count += 1;
        st.away.ms += Date.now() - st.hiddenAt;
        st.hiddenAt = null;
        st.since = Date.now();
      }
      save();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [save]);

  // Proctoring: every way of stepping out of the test, with when.
  useEffect(() => {
    if (!proctored) return;
    const note = (kind: ProctorEvent) => {
      const p = s.current!.proctor;
      if (p.events.length < 300) p.events.push({ kind, at: clamp(Date.now() - s.current!.started) });
      save();
    };
    const onVisibility = () => {
      if (document.hidden) note('TAB_HIDDEN');
    };
    // Another app over the window, the tab still showing. Switching tabs blurs too: wait to see which it was.
    const onBlur = () =>
      window.setTimeout(() => {
        if (document.hidden || document.hasFocus()) return;
        s.current!.proctor.windowLeaves += 1;
        note('WINDOW_LEFT');
      }, 150);
    const onFullscreen = () => {
      const p = s.current!.proctor;
      if (document.fullscreenElement) p.fullscreen = true;
      else if (p.fullscreen) {
        p.fullscreenExits += 1;
        note('FULLSCREEN_EXIT');
      }
      save();
    };
    const onPaste = () => {
      s.current!.proctor.pastes += 1;
      note('PASTE');
    };
    const onCopy = () => {
      s.current!.proctor.copies += 1;
      note('COPY');
    };
    if (document.fullscreenElement) s.current!.proctor.fullscreen = true;
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreen);
    document.addEventListener('paste', onPaste);
    document.addEventListener('copy', onCopy);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('copy', onCopy);
    };
  }, [proctored, save]);

  /** A question came into view (paged tests). */
  const focus = useCallback(
    (id: string) => {
      const st = s.current!;
      if (st.current === id) return;
      if (st.current) {
        giveTo(st.current);
        // Left without an answer: a skip, unless they come back and answer.
        if (!q(st.current).answered) q(st.current).skipped = true;
      } else {
        giveTo(null);
      }
      st.current = id;
      q(id).visits += 1;
      save();
    },
    [save],
  );

  /** An answer was given or changed. `answered` is false when it was cleared. */
  const answer = useCallback(
    (id: string, value: number | number[] | undefined, answered = value !== undefined) => {
      if (!paged) {
        giveTo(id);
        if (q(id).visits === 0) q(id).visits = 1;
      }
      const it = q(id);
      const key = value === undefined ? null : JSON.stringify(value);
      if (answered && value !== undefined) {
        if (it.first === null) it.first = value;
        else if (key !== it.last) it.changes += 1;
      }
      it.last = key;
      it.answered = answered;
      save();
    },
    [paged, save],
  );

  /** The notes, ready to send. */
  const snapshot = useCallback(
    (endedBy: Trace['endedBy'] = 'SUBMIT'): Trace => {
      const st = s.current!;
      giveTo(paged ? st.current : null);
      const questions: Trace['questions'] = {};
      for (const [id, x] of Object.entries(st.questions)) {
        questions[id] = { ms: clamp(x.ms), visits: Math.min(x.visits, 10_000), changes: Math.min(x.changes, 10_000), skipped: x.skipped, first: x.first };
      }
      save();
      const p = st.proctor;
      const proctor: Proctor | undefined = proctored
        ? {
            fullscreen: p.fullscreen,
            fullscreenExits: Math.min(p.fullscreenExits, 10_000),
            windowLeaves: Math.min(p.windowLeaves, 10_000),
            pastes: Math.min(p.pastes, 10_000),
            copies: Math.min(p.copies, 10_000),
            events: p.events.slice(0, 300),
          }
        : undefined;
      return { ms: clamp(st.total), away: { count: Math.min(st.away.count, 10_000), ms: clamp(st.away.ms) }, proctor, endedBy, questions };
    },
    [paged, proctored, save],
  );

  /** Start again - for a check taken again on the same screen. */
  const reset = useCallback(() => {
    s.current = fresh();
    if (storageKey) sessionStorage.removeItem(storageKey);
  }, [storageKey]);

  // One object for the life of the screen, so effects that use it do not re-run.
  return useMemo(() => ({ focus, answer, snapshot, reset }), [focus, answer, snapshot, reset]);
}

/** "1 min 05 s", "42 s". */
export function duration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '–';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${String(s % 60).padStart(2, '0')} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}
