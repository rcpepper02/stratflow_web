import { useRef, useState } from 'react';
import { MAP_UTILITY_TYPES, MAX_DRAW_WEIGHT, MIN_DRAW_WEIGHT, PLAYER_COLORS } from '../../../shared/contracts.js';
import { EditorToolbar } from './EditorToolbar.jsx';
import { MapImage } from './MapImage.jsx';
import { MapObjectIcon, mapObjectNames } from './MapObjectIcon.jsx';
import { createGraphId } from './graph.js';
import './player-map.css';

function playerColor(player, index) {
  return player.color ?? PLAYER_COLORS[index % PLAYER_COLORS.length];
}

function MapPalette({ label, selectedColor, onChange }) {
  return (
    <div className="map-palette" role="group" aria-label={label}>
      {PLAYER_COLORS.map((color) => {
        const name = color === 'red' ? 'Red (enemy)' : color[0].toUpperCase() + color.slice(1);
        return <button key={color} data-color={color} className="map-swatch" type="button" title={name}
          aria-label={name} aria-pressed={selectedColor === color} onClick={() => onChange(color)} />;
      })}
    </div>
  );
}

function TransitionList({ direction, transitions, nodesById, onNavigate }) {
  const previous = direction === 'previous';
  const heading = previous ? 'Previous game states' : 'Next game states';

  return (
    <nav className={`map-transitions map-transitions-${direction}`} aria-label={heading}>
      <h3>{heading}</h3>
      {transitions.length === 0 ? (
        <p className="muted">{previous ? 'No incoming transitions.' : 'No outgoing transitions.'}</p>
      ) : (
        <ul>
          {transitions.map(({ id, nodeId, condition }) => (
            <li key={id}>
              <button type="button" onClick={() => onNavigate(nodeId)}>
                <strong>{nodesById.get(nodeId).title}</strong>
                <span>{condition}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}

export function PlayerMap({ node, map, mapLoading, transitions, nodesById, onNavigate, onNoteChange,
  onPlayersChange, onUtilitiesChange, onStroke, onErase, onClose, onSave, saveStatus }) {
  const players = node.players.map((player, index) => ({ ...player, color: playerColor(player, index) }));
  const utilities = node.utilities ?? [];
  const [active, setActive] = useState(null);
  const [tool, setTool] = useState(null);
  const [brush, setBrush] = useState({ color: 'green', weight: 6 });
  const colorButton = useRef(null);
  const drawButton = useRef(null);
  const eraseButton = useRef(null);
  const addButton = useRef(null);
  const noteButton = useRef(null);
  const selectedUtility = active?.kind === 'utility' ? utilities.find(({ id }) => id === active.id) : undefined;
  const selected = selectedUtility ? undefined : players.find(({ id }) => id === active?.id) ?? players[0];
  const removeLabel = selectedUtility ? `Remove selected ${mapObjectNames[selectedUtility.type]}` : 'Remove selected player';

  function addPlayer() {
    const id = createGraphId();
    onPlayersChange((current) => {
      const slot = current.length;
      const x = slot ? 0.14 + ((slot - 1) % 7) * 0.12 : 0.5;
      const y = slot ? 0.18 + (Math.floor((slot - 1) / 7) % 6) * 0.12 : 0.5;
      const colorsInUse = new Set(current.map(playerColor));
      const color = PLAYER_COLORS.find((candidate) => !colorsInUse.has(candidate)) ?? PLAYER_COLORS[slot % PLAYER_COLORS.length];
      return [...current, { id, x, y, color }];
    });
    selectPlayer(id);
  }

  function selectPlayer(id) { setActive({ kind: 'player', id }); }

  function selectUtility(id) {
    setActive({ kind: 'utility', id });
    setTool((current) => current === 'color' ? null : current);
  }

  function addObject(type) {
    if (type === 'player') {
      addPlayer();
    } else {
      const id = createGraphId();
      const size = type === 'smoke' ? 0.15 : 0.11;
      onUtilitiesChange((current) => {
        const candidates = [{ x: 0.5, y: 0.5 }, ...Array.from({ length: 25 }, (_, index) => ({
          x: 0.22 + (index % 5) * 0.14, y: 0.22 + Math.floor(index / 5) * 0.14,
        }))];
        const occupied = [...players, ...current];
        const position = candidates.find(({ x, y }) => occupied.every((item) =>
          Math.hypot(item.x - x, item.y - y) > (size + (item.size ?? 0.03)) / 2)) ?? candidates[0];
        return [...current, { id, type, size, ...position }];
      });
      selectUtility(id);
    }
    setTool(null);
    addButton.current?.focus();
  }

  function updateObject(update, id, changes) {
    update((current) => {
      const item = current.find((entry) => entry.id === id);
      if (!item || Object.entries(changes).every(([key, value]) => item[key] === value)) return current;
      return current.map((entry) => entry.id === id ? { ...entry, ...changes } : entry);
    });
  }

  function updatePlayer(id, changes) { updateObject(onPlayersChange, id, changes); }
  function updateUtility(id, changes) { updateObject(onUtilitiesChange, id, changes); }

  function removeSelected() {
    if (selectedUtility) {
      onUtilitiesChange((current) => current.filter(({ id }) => id !== selectedUtility.id));
    } else if (selected) {
      onPlayersChange((current) => current.map((player, index) => ({ ...player, color: playerColor(player, index) }))
        .filter(({ id }) => id !== selected.id));
    }
    setActive(null);
    if (tool === 'color') setTool(null);
  }

  return (
    <section className="player-map" aria-labelledby="player-map-title" onKeyDown={(event) => {
      if (event.key !== 'Escape' || !tool) return;
      event.stopPropagation();
      setTool(null);
      const trigger = { add: addButton, draw: drawButton, color: colorButton, erase: eraseButton, note: noteButton }[tool];
      trigger.current?.focus();
    }}>
      <h2 id="player-map-title">{node.title}</h2>
      <div className="map-workspace-container">
        <div className="map-workspace">
          <TransitionList direction="previous" transitions={transitions.incoming} nodesById={nodesById} onNavigate={onNavigate} />
          <div className="map-surface">
            {mapLoading && <p className="map-message muted" role="status">Loading map…</p>}
            {!mapLoading && !map && <p className="map-message" role="alert">Map image unavailable.</p>}
            {map && <MapImage key={map.imageUrl} map={map} players={players} selectedId={selected?.id}
              onSelect={selectPlayer} onMove={updatePlayer} utilities={utilities} selectedUtilityId={selectedUtility?.id}
              onUtilitySelect={selectUtility} onUtilityChange={updateUtility} strokes={node.strokes ?? []}
              brush={tool === 'draw' ? brush : null} onStroke={onStroke} erasing={tool === 'erase'} onErase={onErase} />}
          </div>
          <TransitionList direction="next" transitions={transitions.outgoing} nodesById={nodesById} onNavigate={onNavigate} />
        </div>
      </div>

      <EditorToolbar label="Map actions" onSave={onSave} saveStatus={saveStatus}>
        <button type="button" autoFocus aria-label="Back to flowchart" title="Back to flowchart" onClick={onClose}>Back</button>
        <div className="map-tool add-map-tool">
          <button ref={addButton} className="flow-icon-button" type="button" aria-label="Add map object" title="Add map object"
            aria-expanded={tool === 'add'} aria-controls={tool === 'add' ? 'map-object-options' : undefined}
            onClick={() => setTool(tool === 'add' ? null : 'add')}>
            <span className="plus-icon" aria-hidden="true" />
          </button>
          {tool === 'add' && <div className="map-popover map-palette" id="map-object-options" role="group" aria-label="Map objects">
            {['player', ...MAP_UTILITY_TYPES].map((type) => (
              <button key={type} className="map-object-option" data-utility={type} type="button"
                aria-label={`Add ${mapObjectNames[type]}`} title={`Add ${mapObjectNames[type]}`} onClick={() => addObject(type)}>
                <MapObjectIcon type={type} />
              </button>
            ))}
          </div>}
        </div>
        <button className="flow-icon-button" type="button" aria-label={removeLabel} title={removeLabel}
          disabled={!selected && !selectedUtility} onClick={removeSelected}><span className="trash-icon" aria-hidden="true" /></button>

        <div className="map-tool">
          <button ref={colorButton} className="flow-icon-button" type="button" disabled={!selected}
            aria-label="Player color" title="Player color" aria-expanded={tool === 'color'}
            aria-controls={tool === 'color' ? 'player-colors' : undefined}
            onClick={() => setTool(tool === 'color' ? null : 'color')}>
            <span className="dropper-icon" aria-hidden="true" />
          </button>
          {tool === 'color' && selected && <div className="map-popover" id="player-colors">
            <MapPalette label="Player colors" selectedColor={selected.color} onChange={(color) => {
              updatePlayer(selected.id, { color });
              setTool(null);
              colorButton.current.focus();
            }} />
          </div>}
        </div>

        <div className="map-tool draw-tool">
          <button ref={drawButton} className="flow-icon-button" type="button" disabled={!map}
            aria-label={tool === 'draw' ? 'Stop drawing' : 'Draw on map'} title={tool === 'draw' ? 'Stop drawing' : 'Draw on map'}
            aria-expanded={tool === 'draw'} aria-controls={tool === 'draw' ? 'drawing-controls' : undefined}
            onClick={() => setTool(tool === 'draw' ? null : 'draw')}>
            <span className={tool === 'draw' ? 'close-tool-icon' : 'marker-icon'} aria-hidden="true" />
          </button>
          {tool === 'draw' && <div className="map-popover" id="drawing-controls">
            <MapPalette label="Drawing colors" selectedColor={brush.color}
              onChange={(color) => setBrush((current) => ({ ...current, color }))} />
            <label className="draw-weight">
              <span>Line weight <output>{brush.weight}</output></span>
              <input type="range" min={MIN_DRAW_WEIGHT} max={MAX_DRAW_WEIGHT} value={brush.weight}
                onChange={(event) => setBrush({ ...brush, weight: Number(event.currentTarget.value) })} />
            </label>
          </div>}
        </div>
        <button ref={eraseButton} className="flow-icon-button" type="button" disabled={!map}
          aria-label="Erase drawings" title="Erase drawings" aria-pressed={tool === 'erase'}
          onClick={() => setTool(tool === 'erase' ? null : 'erase')}>
          <span className="eraser-icon" aria-hidden="true" />
        </button>
        <div className="map-tool note-tool">
          <button ref={noteButton} className="flow-icon-button" type="button" aria-label="Map note" title="Map note"
            aria-expanded={tool === 'note'} aria-controls={tool === 'note' ? 'map-note' : undefined}
            data-has-note={Boolean(node.note?.trim())} onClick={() => setTool(tool === 'note' ? null : 'note')}>
            <span className="note-icon" aria-hidden="true" />
          </button>
          {tool === 'note' && (
            <div className="map-popover map-note" id="map-note">
              <label htmlFor="map-note-text">Game state note</label>
              <textarea id="map-note-text" rows={5} value={node.note ?? ''} autoFocus
                onChange={(event) => onNoteChange(event.currentTarget.value)} />
            </div>
          )}
        </div>
      </EditorToolbar>
    </section>
  );
}
