import { useRef, useState } from 'react';
import { BaseEdge, EdgeLabelRenderer, Handle, Position } from '@xyflow/react';
import { transitionPath } from './graph.js';

export function GameStateNode({ id, data }) {
  const [editing, setEditing] = useState(false);
  const cancelEdit = useRef(false);
  const editButton = useRef(null);

  function finishEditing(event) {
    const title = event.currentTarget.value.trim();
    if (!cancelEdit.current && title && title !== data.title) data.rename(id, title);
    setEditing(false);
  }

  function handleEditKey(event) {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEdit.current = true;
      editButton.current.focus();
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.currentTarget.reportValidity()) editButton.current.focus();
    }
  }

  return (
    <div className="game-state-node" title={data.title}>
      <Handle type="target" position={Position.Left} />
      {editing ? (
        <input className="game-state-name nodrag nopan" aria-label="Game state name"
          defaultValue={data.title} autoFocus required pattern=".*\S.*"
          onFocus={(event) => event.currentTarget.select()} onBlur={finishEditing}
          onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()} onKeyDown={handleEditKey} />
      ) : <span className="game-state-title">{data.title}</span>}
      <button type="button" className="node-rename nodrag nopan" ref={editButton}
        aria-label={`Rename ${data.title}`} title="Rename game state"
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          data.select(id);
          cancelEdit.current = false;
          setEditing(true);
        }}>
        <span className="pen-icon" aria-hidden="true" />
      </button>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

export function TransitionEdge({ id, markerEnd, selected, data, ...points }) {
  const { path, labelX, labelY } = transitionPath({ ...points, lane: data.lane });
  return (
    <>
      <BaseEdge id={id} path={path} markerEnd={markerEnd} />
      <EdgeLabelRenderer>
        <button
          className="transition-label nodrag nopan"
          type="button"
          title={data.condition}
          aria-label={data.description}
          aria-pressed={selected}
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          onClick={(event) => {
            event.stopPropagation();
            data.select(id);
          }}
        >
          {data.condition}
        </button>
      </EdgeLabelRenderer>
    </>
  );
}
