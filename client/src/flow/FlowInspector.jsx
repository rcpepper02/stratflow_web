export function TransitionInspector({ edge, nodesById, onUpdate, onDelete }) {
  return (
    <>
      <dl className="transition-endpoints">
        <div><dt>From</dt><dd>{nodesById.get(edge.sourceNodeId).title}</dd></div>
        <div><dt>To</dt><dd>{nodesById.get(edge.targetNodeId).title}</dd></div>
      </dl>
      <form onSubmit={(event) => {
        event.preventDefault();
        const condition = new FormData(event.currentTarget).get('condition').trim();
        if (condition) onUpdate(condition);
      }}>
        <label htmlFor="transition-condition">Condition</label>
        <input id="transition-condition" name="condition" defaultValue={edge.condition} required pattern=".*\S.*" />
        <button type="submit">Apply condition</button>
      </form>
      <button className="danger inspector-delete" type="button" onClick={onDelete}>Delete transition</button>
    </>
  );
}

export function NewTransitionForm({ draft, nodes, onAdd, onCancel }) {
  function addTransition(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const condition = fields.get('condition').trim();
    if (!condition) return;

    onAdd({ sourceNodeId: fields.get('source'), targetNodeId: fields.get('target'), condition });
  }

  return (
    <form onSubmit={addTransition}>
      <label htmlFor="transition-from">From</label>
      <select id="transition-from" name="source" defaultValue={draft.source} required>
        {nodes.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
      </select>
      <label htmlFor="transition-to">To</label>
      <select id="transition-to" name="target" defaultValue={draft.target} required>
        {nodes.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
      </select>
      <label htmlFor="new-transition-condition">Condition</label>
      <input id="new-transition-condition" name="condition" autoFocus required pattern=".*\S.*" />
      <button className="primary" type="submit">Create transition</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  );
}
