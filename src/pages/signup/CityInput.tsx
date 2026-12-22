import { useEffect, useRef, useState } from 'react';
import { signupApi, type CitySuggestion } from '../../api/signup';

/**
 * A city box: free typing, with Indian cities and towns suggested after two
 * letters. A suggestion fills in the spelling; nothing has to be picked, so a
 * city the lookup does not know is still accepted. Shared by the student and
 * company sign-up forms so both behave the same.
 */
export default function CityInput({
  id,
  value,
  onChange,
  placeholder = 'Start typing, e.g. Nashik',
  disabled,
}: {
  id: string;
  value: string;
  onChange: (city: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [results, setResults] = useState<CitySuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const latest = useRef(0);
  // A city just picked is not searched for again.
  const picked = useRef<string | null>(null);

  useEffect(() => {
    const text = value.trim();
    if (disabled || text.length < 2 || text === picked.current) {
      setResults([]);
      return;
    }
    const ticket = ++latest.current;
    const t = window.setTimeout(() => {
      signupApi
        .cities(text)
        .then((r) => {
          if (ticket === latest.current) {
            setResults(r);
            setActive(-1);
          }
        })
        .catch(() => setResults([]));
    }, 250);
    return () => window.clearTimeout(t);
  }, [value, disabled]);

  function choose(c: CitySuggestion) {
    picked.current = c.name;
    onChange(c.name);
    setResults([]);
    setOpen(false);
  }

  const listId = `${id}-list`;
  const showList = open && results.length > 0;

  return (
    <div className="su-combo">
      <input
        id={id}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => {
          picked.current = null;
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => (a + 1) % results.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => (a <= 0 ? results.length - 1 : a - 1));
          } else if (e.key === 'Enter' && active >= 0) {
            e.preventDefault();
            choose(results[active]!);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
      />
      {showList && (
        <ul className="su-combo-list" id={listId} role="listbox">
          {results.map((c, i) => (
            <li
              key={`${c.name}|${c.state ?? ''}`}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'is-active' : ''}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(c);
              }}
              onMouseEnter={() => setActive(i)}
            >
              <b>{c.name}</b>
              {c.state && <i>{c.state}</i>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
