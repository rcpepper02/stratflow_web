import { useCallback, useEffect, useState } from 'react';
import { requestJson, strategyPath, useApiResource } from './api.js';
import { FlowEditor } from './flow/FlowEditor.jsx';
import { StrategyName } from './StrategyName.jsx';

function StrategyDraft({ record, map, mapLoading, onSaved }) {
  const [saved, setSaved] = useState({ name: record.name, graph: record.graph, revision: record.revision });
  const [draft, setDraft] = useState({ name: record.name, graph: record.graph });
  const [saveStatus, setSaveStatus] = useState('idle');
  const [reloadStatus, setReloadStatus] = useState('idle');
  const [reloadCount, setReloadCount] = useState(0);
  const dirty = draft.name.trim() !== saved.name || draft.graph !== saved.graph;

  const updateGraph = useCallback((update) => {
    setDraft((current) => {
      const graph = update(current.graph);
      return graph === current.graph ? current : { ...current, graph };
    });
  }, []);

  function updateName(name) {
    setDraft((current) => name === current.name ? current : { ...current, name });
  }

  useEffect(() => {
    if (!dirty) return;

    function confirmLeaving(event) {
      event.preventDefault();
      event.returnValue = true;
    }

    window.addEventListener('beforeunload', confirmLeaving);
    return () => window.removeEventListener('beforeunload', confirmLeaving);
  }, [dirty]);

  async function saveStrategy() {
    const name = draft.name.trim();
    if (!dirty || !name || saveStatus === 'saving' || saveStatus === 'conflict') return;

    const snapshot = { name, graph: draft.graph };
    setSaveStatus('saving');
    try {
      const result = await requestJson(strategyPath(record.id), {
        method: 'PUT',
        body: { ...snapshot, expectedRevision: saved.revision },
      });
      setSaved({ ...snapshot, revision: result.revision });
      setSaveStatus('idle');
      onSaved(result);
    } catch (error) {
      setSaveStatus(error.status === 409 ? 'conflict' : 'error');
    }
  }

  async function reloadSavedStrategy() {
    if (reloadStatus === 'loading') return;

    setReloadStatus('loading');
    let latest;
    try {
      latest = await requestJson(strategyPath(record.id), { cache: 'no-store' });
    } catch {
      setReloadStatus('error');
      return;
    }

    setReloadStatus('idle');
    if (!window.confirm('Discard your unsaved changes and load the saved strategy?')) return;

    const { name, graph, revision } = latest;
    setDraft({ name, graph });
    setSaved({ name, graph, revision });
    setSaveStatus('idle');
    setReloadCount((previous) => previous + 1);
    onSaved(latest);
  }

  const saveMessage = saveStatus === 'saving' ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved';

  return (
    <main className="strategy-editor-page">
      <div className="editor-heading">
        <StrategyName key={reloadCount} name={draft.name} onChange={updateName} />
        <div className="editor-meta">
          <span>{map?.name ?? record.mapId}</span>
          <span role="status">{saveMessage}</span>
        </div>
        {saveStatus === 'error' && <p role="alert" className="error-text">Save failed. Try again.</p>}
        {saveStatus === 'conflict' && (
          <div className="editor-conflict">
            <p role="alert" className="error-text">A newer version is already saved.</p>
            {reloadStatus === 'error' && <p role="alert" className="error-text">Could not load the saved version. Try again.</p>}
            <button type="button" onClick={reloadSavedStrategy} disabled={reloadStatus === 'loading'}>
              {reloadStatus === 'loading' ? 'Loading saved version…' : 'Reload saved version'}
            </button>
          </div>
        )}
      </div>
      <FlowEditor key={reloadCount} graph={draft.graph} map={map} mapLoading={mapLoading}
        onGraphChange={updateGraph} onSave={saveStrategy} saveStatus={saveStatus} />
    </main>
  );
}

export function StrategyDetail({ id, maps, onSaved }) {
  const strategy = useApiResource(strategyPath(id));
  const record = strategy.data;
  const map = maps.data?.find(({ id: mapId }) => mapId === record?.mapId);

  if (record) return <StrategyDraft key={record.id} record={record} map={map} mapLoading={maps.status === 'loading'} onSaved={onSaved} />;

  return (
    <main className="page">
      {strategy.status === 'loading' && <p role="status">Loading strategy…</p>}
      {strategy.status === 'error' && (
        <div className="status-block">
          <h1>{strategy.error.status === 404 ? 'Strategy not found' : 'Could not load strategy'}</h1>
          {strategy.error.status !== 404 && <button type="button" onClick={strategy.retry}>Retry strategy</button>}
        </div>
      )}
    </main>
  );
}
