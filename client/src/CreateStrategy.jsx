import { useState } from 'react';
import { requestJson, strategyPath } from './api.js';
import { FolderOptions } from './FolderOptions.jsx';

export function CreateStrategy({ maps, folders }) {
  const [isCreating, setIsCreating] = useState(false);
  const [message, setMessage] = useState('');

  async function createStrategy(event) {
    event.preventDefault();
    if (isCreating) return;

    const fields = new FormData(event.currentTarget);
    const name = fields.get('name').trim();
    if (!name) {
      setMessage('Enter a strategy name.');
      event.currentTarget.elements.namedItem('name').focus();
      return;
    }

    setMessage('');
    setIsCreating(true);
    try {
      const strategy = await requestJson('/strategies', {
        method: 'POST', body: { name, mapId: fields.get('mapId'), folderId: fields.get('folderId') || null },
      });
      window.location.assign(strategyPath(strategy.id));
    } catch (error) {
      setMessage(error.status === 400 ? error.message : 'Could not create the strategy. Try again.');
      setIsCreating(false);
    }
  }

  return (
    <main className="page new-strategy-page" id="new-strategy">
      <div className="page-heading"><h1>New strategy</h1></div>
      <div className="panel create-panel">
        {maps.status === 'loading' && <p className="muted" role="status">Loading maps…</p>}
        {maps.status === 'error' && (
          <div className="status-block">
            <p role="alert">Could not load maps.</p>
            <button type="button" onClick={maps.retry}>Retry maps</button>
          </div>
        )}
        {maps.status === 'ready' && maps.data.length === 0 && <p className="muted">No maps are available.</p>}
        {maps.status === 'ready' && maps.data.length > 0 && (
          <form onSubmit={createStrategy}>
            <label htmlFor="strategy-name">Strategy name</label>
            <input id="strategy-name" name="name" required disabled={isCreating} />
            <label htmlFor="strategy-map">Map</label>
            <select id="strategy-map" name="mapId" required defaultValue="" disabled={isCreating}>
              <option value="" disabled>Select a map</option>
              {maps.data.map((map) => <option key={map.id} value={map.id}>{map.name}</option>)}
            </select>
            <label htmlFor="strategy-folder">Folder</label>
            <select id="strategy-folder" name="folderId" disabled={isCreating}>
              <FolderOptions folders={folders} />
            </select>
            {message && <p className="error-text" role="alert">{message}</p>}
            <button className="primary" type="submit" disabled={isCreating}>
              {isCreating ? 'Creating…' : 'Create strategy'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
