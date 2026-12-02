export const mapObjectNames = {
  player: 'Player', smoke: 'Smoke', flash: 'Flashbang', molotov: 'Molotov', he: 'HE grenade',
};

const shapes = {
  player: <circle cx="16" cy="16" r="8" />,
  smoke: <path d="M5 24a5 5 0 0 1-1-9 6 6 0 0 1 7-7 7 7 0 0 1 12 3 6 6 0 0 1 4 10 5 5 0 0 1-5 3Z" />,
  flash: <path d="m16 1 2.7 9.1 7.4-5.8-3.3 8.8L32 16l-9.2 2.9 3.3 8.8-7.4-5.8L16 31l-2.7-9.1-7.4 5.8 3.3-8.8L0 16l9.2-2.9-3.3-8.8 7.4 5.8Z" />,
  molotov: <path d="M18 2c1 6 7 7 7 15 0 7-4 12-10 12-6 0-10-4-10-10 0-4 3-7 6-10 0 4 1 5 2 6 3-3 5-8 5-13Zm-3 24c3 0 5-2 5-5 0-2-1-3-3-6 0 4-4 5-4 8 0 1 1 3 2 3Z" fillRule="evenodd" />,
  he: <path d="M16 3c2-3 5-2 6 2 4-2 7 1 6 5 4 1 5 5 1 8 3 4 0 7-4 7-1 5-5 6-8 2-3 4-7 3-9-1-5 1-7-2-5-6-4-2-4-6 0-8-1-4 2-7 6-6 2-4 5-5 7-3Z" />,
};

export function MapObjectIcon({ type }) {
  return <svg className="map-object-icon" viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">{shapes[type]}</svg>;
}
