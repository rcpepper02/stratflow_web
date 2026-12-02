export function pointerPosition({ clientX, clientY }, { left, top, width, height }) {
  return { x: (clientX - left) / width, y: (clientY - top) / height };
}

export function dragPosition(pointer, offset) {
  return { x: clampCoordinate(pointer.x - offset.x), y: clampCoordinate(pointer.y - offset.y) };
}

export function mapRadius(point, center, { width, height }) {
  return Math.hypot(point.x - center.x, (point.y - center.y) * height / width);
}

export function utilitySize(value) {
  return Math.min(MAX_UTILITY_SIZE, Math.max(MIN_UTILITY_SIZE, value));
}

function clampCoordinate(value) {
  return Math.min(1, Math.max(0, value));
}
export const DRAW_BASE_WIDTH = 768;
const eraserTolerance = 7;


function distanceToSegmentSquared(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = dx * dx + dy * dy;
  const fraction = length ? clampCoordinate(((point.x - start.x) * dx + (point.y - start.y) * dy) / length) : 0;
  return (point.x - start.x - fraction * dx) ** 2 + (point.y - start.y - fraction * dy) ** 2;
}

export function erasedStrokeIds(strokes, from, to, { width, height }) {
  const toPixels = ({ x, y }) => ({ x: x * width, y: y * height });
  const start = toPixels(from);
  const end = toPixels(to);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / eraserTolerance));
  const samples = Array.from({ length: steps + 1 }, (_, step) => ({
    x: start.x + dx * step / steps,
    y: start.y + dy * step / steps,
  }));

  const ids = new Set();
  for (const { id, weight, points } of strokes) {
    const radiusSquared = (eraserTolerance + weight * width / (2 * DRAW_BASE_WIDTH)) ** 2;
    const pixels = points.map(toPixels);
    const hit = pixels.some((point, index) => {
      const previous = pixels[index - 1] ?? point;
      return samples.some((sample) => distanceToSegmentSquared(sample, previous, point) <= radiusSquared);
    });
    if (hit) ids.add(id);
  }
  return ids;
}
import { MAX_UTILITY_SIZE, MIN_UTILITY_SIZE } from '../../../shared/contracts.js';

