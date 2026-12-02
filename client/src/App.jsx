import { useEffect, useRef, useState } from 'react';
import { useApiResource } from './api.js';
import { CreateStrategy } from './CreateStrategy.jsx';
import { StrategyDetail } from './StrategyDetail.jsx';
import { StrategyExplorer } from './StrategyExplorer.jsx';
import './explorer.css';

const mobileQuery = '(max-width: 46rem)';
const preferenceKey = 'stratflow.explorer.open';

export function App() {
  const { pathname } = window.location;
  const activeId = /^\/strategies\/([a-zA-Z0-9-]+)\/?$/.exec(pathname)?.[1];
  const maps = useApiResource('/maps');
  const folders = useApiResource('/folders');
  const strategies = useApiResource('/strategies');
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(mobileQuery).matches);
  const [desktopOpen, setDesktopOpen] = useState(() => localStorage.getItem(preferenceKey) !== 'false');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeDeleted, setActiveDeleted] = useState(false);
  const toggle = useRef(null);
  const explorerOpen = isMobile ? mobileOpen : desktopOpen;

  useEffect(() => {
    const query = window.matchMedia(mobileQuery);
    function update(event) {
      setIsMobile(event.matches);
      setMobileOpen(false);
    }
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!isMobile || !mobileOpen) return;

    function dismissOnEscape(event) {
      if (event.key !== 'Escape' || document.querySelector('#strategy-explorer dialog[open]')) return;
      setMobileOpen(false);
      toggle.current.focus();
    }

    document.addEventListener('keydown', dismissOnEscape);
    return () => document.removeEventListener('keydown', dismissOnEscape);
  }, [isMobile, mobileOpen]);

  useEffect(() => {
    if (activeDeleted) window.location.replace('/');
  }, [activeDeleted]);

  function toggleExplorer() {
    if (isMobile) {
      setMobileOpen(!mobileOpen);
    } else {
      setDesktopOpen(!desktopOpen);
      localStorage.setItem(preferenceKey, String(!desktopOpen));
    }
  }

  function closeMobileExplorer() {
    if (!isMobile) return;
    setMobileOpen(false);
    toggle.current.focus();
  }

  function updateStrategySummary({ id, name, mapId, revision, createdAt, updatedAt }) {
    const summary = { id, name, mapId, revision, createdAt, updatedAt };
    strategies.updateData((records) => records.map((record) => record.id === id ? { ...record, ...summary } : record)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id)));
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <button type="button" className="explorer-toggle" ref={toggle} aria-expanded={explorerOpen}
            aria-controls="strategy-explorer" aria-label={explorerOpen ? 'Collapse strategy explorer' : 'Expand strategy explorer'}
            onClick={toggleExplorer}>
            <span className="sidebar-icon" aria-hidden="true" />
          </button>
          <a className="wordmark" href="/">Stratflow</a>
        </div>
      </header>
      <div className="app-layout" data-explorer-open={explorerOpen}>
        <StrategyExplorer folders={folders} strategies={strategies} activeId={activeId} open={explorerOpen}
          onNavigate={closeMobileExplorer} onActiveDeleted={() => setActiveDeleted(true)} />
        {isMobile && mobileOpen && <button type="button" className="explorer-backdrop" tabIndex={-1}
          aria-label="Dismiss strategy explorer" onClick={closeMobileExplorer} />}
        <div className="app-content" inert={isMobile && mobileOpen}>
          {pathname === '/' && <CreateStrategy maps={maps} folders={folders.data ?? []} />}
          {activeId && !activeDeleted && <StrategyDetail id={activeId} maps={maps} onSaved={updateStrategySummary} />}
          {pathname !== '/' && !activeId && (
            <main className="page">
              <h1>Page not found</h1>
              <p><a href="/">Home</a></p>
            </main>
          )}
        </div>
      </div>
    </div>
  );
}
