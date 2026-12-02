import { useCallback, useMemo, useRef, useState } from 'react';
import { Background, Controls, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { GameStateNode, TransitionEdge } from './FlowElements.jsx';
import { EditorToolbar } from './EditorToolbar.jsx';
import { NewTransitionForm, TransitionInspector } from './FlowInspector.jsx';
import { PlayerMap } from './PlayerMap.jsx';
import {
  addGameStateStroke, createGraphId, duplicateGameState, eraseGameStateStrokes, mapTransitions, moveGameStates,
  nodeHeight, nodeWidth, removeGameState, transitionLanes, updateGameStateNote, updateGameStatePlayers, updateGameStateUtilities,
} from './graph.js';
import './flow.css';

const nodeTypes = { gameState: GameStateNode };
const edgeTypes = { transition: TransitionEdge };
const arrow = { type: MarkerType.ArrowClosed, color: 'var(--flow-edge)' };
const selectedArrow = { ...arrow, color: 'var(--flow-edge-selected)' };

export function FlowEditor(props) {
  return <ReactFlowProvider><Editor {...props} /></ReactFlowProvider>;
}

function Editor({ graph, map, mapLoading, onGraphChange, onSave, saveStatus }) {
  const flow = useReactFlow();
  const canvas = useRef(null);
  const [selection, setSelection] = useState(null);
  const [measurements, setMeasurements] = useState(() => new Map());
  const [draft, setDraft] = useState(null);
  const [mapOpen, setMapOpen] = useState(false);

  const select = useCallback((kind, id) => {
    setDraft(null);
    setSelection({ kind, id });
  }, []);
  const selectNode = useCallback((id) => select('node', id), [select]);
  const selectTransition = useCallback((id) => select('transition', id), [select]);
  const renameGameState = useCallback((id, title) => {
    onGraphChange((current) => ({
      ...current,
      nodes: current.nodes.map((node) => node.id === id ? { ...node, title } : node),
    }));
  }, [onGraphChange]);
  const nodesById = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);
  const lanes = useMemo(() => transitionLanes(graph.edges), [graph.edges]);
  const selectedNode = selection?.kind === 'node' ? nodesById.get(selection.id) : undefined;
  const selectedEdge = selection?.kind === 'transition' ? graph.edges.find(({ id }) => id === selection.id) : undefined;
  const showingMap = Boolean(selectedNode && mapOpen);

  const nodes = useMemo(() => graph.nodes.map((node) => ({
    id: node.id,
    type: 'gameState',
    position: { x: node.x, y: node.y },
    width: nodeWidth,
    height: nodeHeight,
    measured: measurements.get(node.id),
    selected: selectedNode?.id === node.id,
    ariaLabel: node.title,
    data: { title: node.title, rename: renameGameState, select: selectNode },
  })), [graph.nodes, measurements, selectedNode?.id, renameGameState, selectNode]);

  const edges = useMemo(() => graph.edges.map((edge) => {
    const selected = selectedEdge?.id === edge.id;
    const description = `${nodesById.get(edge.sourceNodeId).title} to ${nodesById.get(edge.targetNodeId).title}: ${edge.condition}`;
    return {
      id: edge.id,
      type: 'transition',
      source: edge.sourceNodeId,
      target: edge.targetNodeId,
      selected,
      markerEnd: selected ? selectedArrow : arrow,
      ariaLabel: description,
      data: { condition: edge.condition, description, lane: lanes.get(edge.id), select: selectTransition },
    };
  }), [graph.edges, nodesById, lanes, selectedEdge?.id, selectTransition]);

  function syncSelection(changes, kind) {
    const selectionChanges = changes.getByType('select');
    const selected = selectionChanges.find((change) => change.selected);
    if (selected) {
      if (kind === 'node') selectNode(selected.id);
      else selectTransition(selected.id);
    } else if (selectionChanges.length) {
      setSelection((current) => current?.kind === kind && selectionChanges.some(({ id }) => id === current.id) ? null : current);
    }
  }

  function onNodesChange(changes) {
    const positions = new Map();
    const dimensions = [];
    for (const change of changes.getByType('position')) {
      if (change.position) positions.set(change.id, change.position);
    }
    for (const change of changes.getByType('dimensions')) {
      if (change.dimensions) dimensions.push(change);
    }
    if (positions.size) onGraphChange((current) => moveGameStates(current, positions));
    if (dimensions.length) {
      setMeasurements((current) => {
        const next = new Map(current);
        for (const change of dimensions) next.set(change.id, change.dimensions);
        return next;
      });
    }
    syncSelection(changes, 'node');
  }

  function addGameState() {
    const bounds = canvas.current.getBoundingClientRect();
    const center = flow.screenToFlowPosition({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 });
    const position = { x: center.x - nodeWidth / 2, y: center.y - nodeHeight / 2 };
    findOpenPosition(position);

    const node = { id: createGraphId(), title: 'New game state', ...position, players: [] };
    onGraphChange((current) => ({ ...current, nodes: [...current.nodes, node] }));
    select('node', node.id);
    setMapOpen(false);
    flow.setCenter(position.x + nodeWidth / 2, position.y + nodeHeight / 2, { zoom: flow.getZoom() });
  }

  function findOpenPosition(position) {
    while (graph.nodes.some(({ x, y }) => Math.abs(x - position.x) < nodeWidth + 32 && Math.abs(y - position.y) < nodeHeight + 16)) {
      position.x += nodeWidth + 84;
    }
  }

  function copySelectedNode() {
    if (!selectedNode) return;
    const id = createGraphId();
    const position = { x: selectedNode.x + 28, y: selectedNode.y + 96 };
    findOpenPosition(position);
    onGraphChange((current) => duplicateGameState(current, selectedNode.id, id, position));
    selectNode(id);
    flow.setCenter(position.x + nodeWidth / 2, position.y + nodeHeight / 2, { zoom: flow.getZoom() });
  }

  function deleteGameState(id) {
    onGraphChange((current) => removeGameState(current, id));
    setMeasurements((current) => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
    setSelection(null);
  }

  function openTransitionForm(connection) {
    setSelection(null);
    setDraft(connection);
  }

  function startTransition() {
    const source = selectedNode?.id ?? graph.nodes[0].id;
    const target = graph.nodes.find(({ id }) => id !== source)?.id ?? source;
    openTransitionForm({ source, target });
  }

  function addTransition(fields) {
    const edge = { id: createGraphId(), ...fields };
    onGraphChange((current) => ({ ...current, edges: [...current.edges, edge] }));
    selectTransition(edge.id);
  }

  function updateTransition(id, condition) {
    if (selectedEdge?.condition === condition) return;
    onGraphChange((current) => ({
      ...current,
      edges: current.edges.map((edge) => edge.id === id ? { ...edge, condition } : edge),
    }));
  }

  function deleteTransition(id) {
    onGraphChange((current) => ({ ...current, edges: current.edges.filter((edge) => edge.id !== id) }));
    setSelection(null);
  }

  function openNodeMap(id) {
    selectNode(id);
    setMapOpen(true);
  }

  function closeNodeMap() {
    setMapOpen(false);
    requestAnimationFrame(() => canvas.current?.querySelector('.react-flow__node.selected')?.focus());
  }

  return (
    <section className="flow-editor" aria-label="Strategy flowchart">
      <div className="flow-canvas" ref={canvas} inert={showingMap} aria-hidden={showingMap} onKeyDownCapture={(event) => {
        if (event.key !== 'Enter' || !event.target.matches('.react-flow__node')) return;
        event.preventDefault();
        event.stopPropagation();
        openNodeMap(event.target.dataset.id);
      }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          colorMode="light"
          onNodesChange={onNodesChange}
          onEdgesChange={(changes) => syncSelection(changes, 'transition')}
          onNodeClick={(_event, node) => selectNode(node.id)}
          onNodeDoubleClick={(_event, node) => openNodeMap(node.id)}
          onEdgeClick={(_event, edge) => selectTransition(edge.id)}
          onPaneClick={() => { setSelection(null); setDraft(null); }}
          onConnect={openTransitionForm}
          selectNodesOnDrag={false}
          zoomOnDoubleClick={false}
          deleteKeyCode={null}
          multiSelectionKeyCode={null}
          selectionKeyCode={null}
          edgesFocusable={false}
          elevateEdgesOnSelect={false}
          fitView
          fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
        >
          <Background gap={24} size={1.5} />
          <Controls showInteractive={false} />
        </ReactFlow>
        {graph.nodes.length === 0 && <p className="flow-empty">Add a game state to start the flowchart.</p>}
      </div>

      {!showingMap && <button className="flow-add-transition" type="button" disabled={!graph.nodes.length} onClick={startTransition}>
        Add transition
      </button>}
      {(draft || selectedEdge) && (
        <aside className="panel flow-inspector" aria-labelledby="inspector-heading">
          <h2 id="inspector-heading">{draft ? 'New transition' : 'Transition'}</h2>
          {draft && <NewTransitionForm key={JSON.stringify([draft.source, draft.target])}
            draft={draft} nodes={graph.nodes} onAdd={addTransition} onCancel={() => setDraft(null)} />}
          {selectedEdge && <TransitionInspector key={selectedEdge.id} edge={selectedEdge} nodesById={nodesById}
            onUpdate={(condition) => updateTransition(selectedEdge.id, condition)} onDelete={() => deleteTransition(selectedEdge.id)} />}
        </aside>
      )}
      {showingMap && (
        <PlayerMap key={selectedNode.id} node={selectedNode} map={map} mapLoading={mapLoading}
          transitions={mapTransitions(graph.edges, selectedNode.id)} nodesById={nodesById} onNavigate={openNodeMap}
          onNoteChange={(note) => onGraphChange((current) => updateGameStateNote(current, selectedNode.id, note))}
          onPlayersChange={(update) => onGraphChange((current) => updateGameStatePlayers(current, selectedNode.id, update))}
          onUtilitiesChange={(update) => onGraphChange((current) => updateGameStateUtilities(current, selectedNode.id, update))}
          onStroke={(stroke) => onGraphChange((current) => addGameStateStroke(current, selectedNode.id, stroke))}
          onErase={(ids) => onGraphChange((current) => eraseGameStateStrokes(current, selectedNode.id, ids))}
          onClose={closeNodeMap} onSave={onSave} saveStatus={saveStatus} />
      )}

      {!showingMap && <EditorToolbar label="Flowchart actions" onSave={onSave} saveStatus={saveStatus}>
        <button className="flow-icon-button" type="button" aria-label="Add game state" title="Add game state" onClick={addGameState}>
          <span className="plus-icon" aria-hidden="true" />
        </button>
        <button className="flow-icon-button" type="button" aria-label="Duplicate game state" title="Duplicate game state"
          disabled={!selectedNode} onClick={copySelectedNode}><span className="copy-icon" aria-hidden="true" /></button>
        <button className="flow-icon-button" type="button" aria-label="Delete selected game state" title="Delete selected game state"
          disabled={!selectedNode} onClick={() => deleteGameState(selectedNode.id)}>
          <span className="trash-icon" aria-hidden="true" />
        </button>
      </EditorToolbar>}
    </section>
  );
}
