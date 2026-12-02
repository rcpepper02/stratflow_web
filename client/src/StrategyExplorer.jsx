import { useLayoutEffect, useRef, useState } from 'react';
import { requestJson, strategyPath } from './api.js';
import { FolderOptions } from './FolderOptions.jsx';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function groupBy(records, field) {
  const groups = new Map();
  for (const record of records) {
    const parent = record[field] ?? null;
    if (!groups.has(parent)) groups.set(parent, []);
    groups.get(parent).push(record);
  }
  return groups;
}

function ExplorerBranch({ parentId, folderGroups, strategyGroups, activeId, onNavigate, onAction }) {
  const subfolders = folderGroups.get(parentId) ?? [];
  const strategies = strategyGroups.get(parentId) ?? [];

  if (!subfolders.length && !strategies.length) return null;

  return (
    <ul className={`explorer-files${parentId === null ? ' explorer-root' : ''}`}>
      {subfolders.map(({ id, name }) => (
        <li key={id}>
          <details className="map-folder" open>
            <summary>
              <span className="folder-chevron" aria-hidden="true" />
              <span className="folder-icon" aria-hidden="true" />
              <span className="explorer-name" title={name}>{name}</span>
            </summary>
            <ExplorerBranch parentId={id} folderGroups={folderGroups} strategyGroups={strategyGroups}
              activeId={activeId} onNavigate={onNavigate} onAction={onAction} />
          </details>
        </li>
      ))}
      {strategies.map((strategy) => {
        const active = strategy.id === activeId;
        return (
          <li className="explorer-file" key={strategy.id}>
            <a href={strategyPath(strategy.id)} aria-current={active ? 'page' : undefined} onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              if (active) event.preventDefault();
              onNavigate();
            }}>
              <span className="file-icon" aria-hidden="true" />
              <span className="explorer-file-info">
                <span className="explorer-name" title={strategy.name}>{strategy.name}</span>
                <time dateTime={strategy.updatedAt}>{dateFormat.format(new Date(strategy.updatedAt))}</time>
              </span>
            </a>
            <button type="button" className="explorer-move" title="Move strategy" aria-label={`Move ${strategy.name}`}
              onClick={() => onAction({ kind: 'move', strategy })}>Move</button>
            <button type="button" className="explorer-delete" title="Delete strategy" aria-label={`Delete ${strategy.name}`}
              onClick={() => onAction({ kind: 'delete', strategy })}>×</button>
          </li>
        );
      })}
    </ul>
  );
}

export function StrategyExplorer({ folders, strategies, activeId, open, onNavigate, onActiveDeleted }) {
  const [action, setAction] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef(null);
  const newStrategyLink = useRef(null);
  const folderGroups = groupBy(folders.data ?? [], 'parentId');
  const strategyGroups = groupBy(strategies.data ?? [], 'folderId');

  useLayoutEffect(() => {
    if (action && !dialog.current.open) dialog.current.showModal();
  }, [action]);

  function openAction(next) {
    setError('');
    setAction(next);
  }

  async function submitAction(event) {
    event.preventDefault();
    if (pending) return;

    const fields = new FormData(event.currentTarget);
    const destination = fields.get('folder') || null;
    setError('');
    setPending(true);
    try {
      if (action.kind === 'folder') {
        const folder = await requestJson('/folders', {
          method: 'POST', body: { name: fields.get('name').trim(), parentId: destination },
        });
        folders.updateData((current) => [...current, folder].sort((a, b) => a.name.localeCompare(b.name)));
      } else if (action.kind === 'move') {
        const moved = await requestJson(`${strategyPath(action.strategy.id)}/folder`, {
          method: 'PATCH', body: { folderId: destination },
        });
        strategies.updateData((records) => records.map((record) => record.id === moved.id
          ? { ...record, folderId: moved.folderId } : record));
      } else {
        const { id } = action.strategy;
        try {
          await requestJson(strategyPath(id), { method: 'DELETE' });
        } catch (reason) {
          if (reason.status !== 404) throw reason;
        }
        if (id === activeId) {
          onActiveDeleted();
          return;
        }
        strategies.updateData((records) => records.filter((strategy) => strategy.id !== id));
      }
      dialog.current.close();
      newStrategyLink.current.focus();
    } catch (reason) {
      setError(reason.status ? reason.message : 'Request failed. Try again.');
    } finally {
      setPending(false);
    }
  }

  const deleting = action?.kind === 'delete';
  const creating = action?.kind === 'folder';
  const title = deleting ? 'Delete strategy?' : creating ? 'New folder' : 'Move strategy';

  return (
    <aside id="strategy-explorer" className="strategy-explorer" hidden={!open} aria-labelledby="explorer-heading">
      <div className="explorer-header">
        <h2 id="explorer-heading">Strategies</h2>
        <div className="explorer-actions">
          <a className="new-strategy-link" href="/#new-strategy" ref={newStrategyLink} onClick={onNavigate}>+ Strategy</a>
          <button className="new-strategy-link" type="button" disabled={folders.status !== 'ready'}
            onClick={() => openAction({ kind: 'folder' })}>+ Folder</button>
        </div>
      </div>
      <nav className="explorer-nav" aria-label="Saved strategies">
        {(strategies.status === 'loading' || folders.status === 'loading') && <p className="explorer-status" role="status">Loading strategies…</p>}
        {strategies.status === 'error' && (
          <div className="explorer-status status-block"><p role="alert">Could not load strategies.</p>
            <button type="button" onClick={strategies.retry}>Retry strategies</button></div>
        )}
        {folders.status === 'error' && (
          <div className="explorer-status status-block"><p role="alert">Could not load folders.</p>
            <button type="button" onClick={folders.retry}>Retry folders</button></div>
        )}
        {strategies.data?.length === 0 && folders.data?.length === 0 && <p className="explorer-status">No saved strategies yet.</p>}
        <ExplorerBranch parentId={null} folderGroups={folderGroups} strategyGroups={strategyGroups}
          activeId={activeId} onNavigate={onNavigate} onAction={openAction} />
      </nav>

      <dialog ref={dialog} aria-labelledby="explorer-dialog-title" onClose={() => setAction(null)}
        onCancel={(event) => { if (pending) event.preventDefault(); }}>
        <h2 id="explorer-dialog-title">{title}</h2>
        {action && <form className="explorer-dialog-form" onSubmit={submitAction}>
          {!creating && <p>{deleting ? `${action.strategy.name} will be permanently deleted.` : action.strategy.name}</p>}
          {creating && <label>Folder name <input name="name" required pattern=".*\S.*" disabled={pending} /></label>}
          {!deleting && <label>{creating ? 'Parent folder' : 'Destination'}
            <select name="folder" defaultValue={action.strategy?.folderId ?? ''} disabled={pending}>
              <FolderOptions folders={folders.data ?? []} />
            </select>
          </label>}
          {error && <p className="error-text" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button type="button" disabled={pending} onClick={() => dialog.current.close()}>Cancel</button>
            <button type="submit" className={deleting ? 'danger' : 'primary'} disabled={pending}>
              {pending ? 'Working…' : deleting ? 'Delete strategy' : creating ? 'Create folder' : 'Move strategy'}
            </button>
          </div>
        </form>}
      </dialog>
    </aside>
  );
}
