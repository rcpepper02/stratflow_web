import { useRef, useState } from 'react';

export function StrategyName({ name, onChange }) {
  const [editing, setEditing] = useState(false);
  const previousName = useRef(name);
  const cancelled = useRef(false);
  const rename = useRef(null);

  return (
    <div className="strategy-name-heading">
      {editing ? (
        <input className="strategy-name-input" aria-label="Strategy name" value={name} autoFocus required pattern=".*\S.*"
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => onChange(event.currentTarget.value)}
          onBlur={(event) => {
            const title = event.currentTarget.value.trim();
            onChange(cancelled.current || !title ? previousName.current : title);
            setEditing(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              cancelled.current = true;
              rename.current.focus();
            }
            if (event.key === 'Enter') {
              event.preventDefault();
              if (event.currentTarget.reportValidity()) rename.current.focus();
            }
          }} />
      ) : <h1 title={name}>{name}</h1>}
      <button className="strategy-rename" type="button" ref={rename} aria-label="Rename strategy" title="Rename strategy"
        onClick={() => {
          previousName.current = name;
          cancelled.current = false;
          setEditing(true);
        }}>
        <span className="pen-icon" aria-hidden="true" />
      </button>
    </div>
  );
}
