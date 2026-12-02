export function EditorToolbar({ label, onSave, saveStatus, children }) {
  return (
    <div className="flow-toolbar" role="group" aria-label={label}>
      {children}
      <button className="primary flow-save" type="button" onClick={onSave}
        disabled={saveStatus === 'saving' || saveStatus === 'conflict'}>Save</button>
    </div>
  );
}
