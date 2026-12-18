import { useState, type ReactNode } from 'react';
import { ApiError } from '../../api/client';
import './people.css';

/**
 * Choosing several things on a list and doing one thing to all of them: the
 * ticks, the bar that appears once anything is ticked, and running a call on
 * each one in turn so a failure part-way names who was left out.
 */

/** The ticks, kept by id. Only the ticked items still on screen count. */
export function useMany<T>(shown: T[], idOf: (t: T) => string) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const chosen = shown.filter((t) => picked.has(idOf(t)));
  const all = shown.length > 0 && chosen.length === shown.length;
  return {
    chosen,
    all,
    has: (t: T) => picked.has(idOf(t)),
    toggle: (t: T) =>
      setPicked((cur) => {
        const next = new Set(cur);
        const k = idOf(t);
        if (next.has(k)) next.delete(k);
        else next.add(k);
        return next;
      }),
    toggleAll: () => setPicked(all ? new Set() : new Set(shown.map(idOf))),
    clear: () => setPicked(new Set()),
  };
}

export interface Skipped {
  name: string;
  reason: string;
}

/** Runs one call per item, one after another, and keeps going past a failure. */
export async function eachOf<T>(items: T[], nameOf: (t: T) => string, call: (t: T) => Promise<unknown>) {
  let done = 0;
  const skipped: Skipped[] = [];
  for (const t of items) {
    try {
      await call(t);
      done++;
    } catch (e) {
      skipped.push({ name: nameOf(t), reason: e instanceof ApiError ? e.message.replace(/\.$/, '') : 'did not go through' });
    }
  }
  return { done, skipped };
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One sentence for a whole batch, naming anyone left out and why. */
export function tellBatch(n: number, noun: string, verb: string, skipped: Skipped[]) {
  const head = n ? `${count(n, noun)} ${verb}.` : `Nothing was ${verb}.`;
  if (!skipped.length) return head;
  const why = skipped
    .slice(0, 4)
    .map((s) => `${s.name} (${s.reason})`)
    .join(', ');
  return `${head} Left out: ${why}${skipped.length > 4 ? ` and ${skipped.length - 4} more` : ''}.`;
}

/** The "Choose all" box above a list. */
export function ChooseAll({ total, all, onToggle }: { total: number; all: boolean; onToggle: () => void }) {
  if (total === 0) return null;
  return (
    <label className="wd-all">
      <input type="checkbox" checked={all} onChange={onToggle} />
      {all ? `All ${total} chosen` : `Choose all ${total}`}
    </label>
  );
}

/** The bar shown while anything is ticked: what is chosen, the actions, and the open action's form. */
export function ManyBar({
  label,
  actions,
  children,
  error,
  onClear,
}: {
  label: string;
  actions: ReactNode;
  children?: ReactNode;
  error?: string | null;
  onClear: () => void;
}) {
  return (
    <div className="bb" role="region" aria-label="Act on what you chose">
      <div className="bb-row">
        <b>{label}</b>
        <div className="bb-acts">
          {actions}
          <button type="button" className="sa-quiet" onClick={onClear}>
            Clear
          </button>
        </div>
      </div>
      {children}
      {error && <p className="sa-alert">{error}</p>}
    </div>
  );
}

/** Cancel and the one button that does it. */
export function Confirm({ busy, yes, disabled, onCancel }: { busy: boolean; yes: string; disabled?: boolean; onCancel: () => void }) {
  return (
    <div className="cst-actions">
      <button type="button" className="sa-quiet" disabled={busy} onClick={onCancel}>
        Cancel
      </button>
      <button type="submit" className="sa-btn is-small" disabled={busy || disabled}>
        {busy ? 'Working…' : yes}
      </button>
    </div>
  );
}
