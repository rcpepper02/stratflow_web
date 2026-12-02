import { useRef, useState } from 'react';
import { createGraphId } from './graph.js';
import { MapObjectIcon, mapObjectNames } from './MapObjectIcon.jsx';
import { DRAW_BASE_WIDTH, dragPosition, erasedStrokeIds, mapRadius, pointerPosition, utilitySize } from './map-position.js';

const noOffset = { x: 0, y: 0 };

function Drawing({ image, strokes }) {
  const { width, height } = image;

  return (
    <svg className="map-drawing" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {strokes.map(({ id, color, weight, points }) => {
        const thickness = weight * width / DRAW_BASE_WIDTH;
        if (points.length === 1) {
          const [{ x, y }] = points;
          return <circle key={id} data-color={color} cx={x * width} cy={y * height} r={thickness / 2} fill="currentColor" />;
        }
        return <polyline key={id} data-color={color} fill="none" stroke="currentColor" strokeWidth={thickness}
          strokeLinecap="round" strokeLinejoin="round" points={points.map(({ x, y }) => `${x * width},${y * height}`).join(' ')} />;
      })}
    </svg>
  );
}

export function MapImage({ map, players, selectedId, onSelect, onMove, utilities, selectedUtilityId, onUtilitySelect,
  onUtilityChange, strokes, brush, onStroke, erasing, onErase }) {
  const [image, setImage] = useState(null);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState(null);
  const stage = useRef(null);
  const drag = useRef(null);
  const drawing = useRef(null);
  const eraser = useRef(null);
  const editingDrawing = Boolean(brush) || erasing;

  function pointFor(event, offset = noOffset) {
    const bounds = stage.current.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    return dragPosition(pointerPosition(event, bounds), offset);
  }

  function startDrag(event, item, select, update, resize = false) {
    if (event.button !== 0 || drag.current || editingDrawing) return;
    const bounds = stage.current.getBoundingClientRect();
    const pointer = pointerPosition(event, bounds);
    const selected = typeof item.size === 'number' && item.id === selectedUtilityId;
    const radius = resize || selected ? mapRadius(pointer, item, bounds) : 0;
    const onEdge = selected && Math.abs(radius - item.size / 2) * bounds.width <= 6;
    drag.current = { id: item.id, pointerId: event.pointerId, update,
      offset: { x: pointer.x - item.x, y: pointer.y - item.y },
      resize: (resize || onEdge) ? { center: item, offset: item.size / 2 - radius } : null };
    select(item.id);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveMarker(event) {
    const active = drag.current;
    if (active?.pointerId !== event.pointerId || editingDrawing) return;
    if (active.resize) {
      const bounds = stage.current.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const { center, offset } = active.resize;
      const radius = mapRadius(pointerPosition(event, bounds), center, bounds);
      active.update(active.id, { size: utilitySize(2 * (radius + offset)) });
      return;
    }
    const point = pointFor(event, active.offset);
    if (point) active.update(active.id, point);
  }

  function stopDrag(event) {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  }

  function startStroke(event) {
    if (!brush || event.button !== 0 || drawing.current) return;
    const point = pointFor(event);
    if (!point) return;

    event.preventDefault();
    const stroke = { id: createGraphId(), ...brush, points: [point] };
    drawing.current = { pointerId: event.pointerId, stroke };
    setPreview(stroke);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function sampleStroke(event) {
    const active = drawing.current;
    if (!brush || active?.pointerId !== event.pointerId) return;
    const point = pointFor(event);
    if (!point) return;

    const { points } = active.stroke;
    const last = points.at(-1);
    if (Math.hypot(point.x - last.x, point.y - last.y) < 0.001) return;
    active.stroke = { ...active.stroke, points: [...points, point] };
    setPreview(active.stroke);
  }

  function cancelStroke(event) {
    if (drawing.current?.pointerId !== event.pointerId) return;
    drawing.current = null;
    setPreview(null);
  }

  function finishStroke(event) {
    if (drawing.current?.pointerId !== event.pointerId) return;
    sampleStroke(event);
    if (brush) onStroke(drawing.current.stroke);
    cancelStroke(event);
  }

  function eraseBetween(from, to, bounds) {
    if (!strokes.length) return;
    const ids = erasedStrokeIds(strokes, from, to, bounds);
    if (ids.size) onErase(ids);
  }

  function startErase(event) {
    if (event.button !== 0 || eraser.current) return;
    const bounds = stage.current.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    event.preventDefault();
    const point = pointerPosition(event, bounds);
    eraser.current = { pointerId: event.pointerId, point };
    event.currentTarget.setPointerCapture(event.pointerId);
    eraseBetween(point, point, bounds);
  }

  function moveEraser(event) {
    const active = eraser.current;
    if (!erasing || active?.pointerId !== event.pointerId) return;
    const bounds = stage.current.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const point = pointerPosition(event, bounds);
    eraseBetween(active.point, point, bounds);
    active.point = point;
  }

  function cancelGesture(event) {
    cancelStroke(event);
    if (eraser.current?.pointerId === event.pointerId) eraser.current = null;
  }

  function finishErase(event) {
    moveEraser(event);
    cancelGesture(event);
  }

  return (
    <>
      {!image && !failed && <p className="map-message muted" role="status">Loading map…</p>}
      {failed && <p className="map-message" role="alert">Could not load the map image.</p>}
      <div className="map-stage" ref={stage} hidden={!image} data-drawing={editingDrawing}
        style={image && { '--map-aspect': image.width / image.height }}
        onPointerDown={erasing ? startErase : startStroke} onPointerMove={erasing ? moveEraser : sampleStroke}
        onPointerUp={erasing ? finishErase : finishStroke} onPointerCancel={cancelGesture} onLostPointerCapture={cancelGesture}>
        <img src={map.imageUrl} alt={`Overhead layout of ${map.name}`} draggable={false}
          onLoad={(event) => setImage({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
          onError={() => setFailed(true)} />
        {image && <Drawing image={image} strokes={preview && brush ? [...strokes, preview] : strokes} />}
        {players.map((player, index) => (
          <button key={player.id} type="button" className="map-marker" title={`${player.color} player`}
            aria-label={`Select ${player.color} player ${index + 1}`} aria-pressed={selectedId === player.id}
            data-color={player.color} disabled={editingDrawing} style={{ left: `${player.x * 100}%`, top: `${player.y * 100}%` }}
            onClick={() => onSelect(player.id)} onPointerDown={(event) => startDrag(event, player, onSelect, onMove)}
            onPointerMove={moveMarker} onPointerUp={stopDrag} onLostPointerCapture={stopDrag} />
        ))}
        {utilities.map((item, index) => {
          const selected = selectedUtilityId === item.id;
          const name = mapObjectNames[item.type];
          return (
            <div className="map-utility" key={item.id} data-utility={item.type} data-selected={selected}
              style={{ left: `${item.x * 100}%`, top: `${item.y * 100}%`, width: `${item.size * 100}%` }}>
              <button type="button" className="utility-token" aria-label={`Select ${name} ${index + 1}`} title={name}
                aria-pressed={selected} disabled={editingDrawing} onClick={() => onUtilitySelect(item.id)}
                onPointerDown={(event) => startDrag(event, item, onUtilitySelect, onUtilityChange)}
                onPointerMove={moveMarker} onPointerUp={stopDrag} onLostPointerCapture={stopDrag}>
                <MapObjectIcon type={item.type} />
              </button>
              {selected && !editingDrawing && <button className="utility-resize" type="button" aria-label={`Resize ${name}`}
                title={`Drag to resize ${name}`} onPointerDown={(event) => startDrag(event, item, onUtilitySelect, onUtilityChange, true)}
                onPointerMove={moveMarker} onPointerUp={stopDrag} onLostPointerCapture={stopDrag}
                onKeyDown={(event) => {
                  const step = { ArrowLeft: -0.01, ArrowDown: -0.01, ArrowRight: 0.01, ArrowUp: 0.01 }[event.key];
                  if (!step) return;
                  event.preventDefault();
                  onUtilityChange(item.id, { size: utilitySize(item.size + step) });
                }} />}
            </div>
          );
        })}
      </div>
    </>
  );
}
