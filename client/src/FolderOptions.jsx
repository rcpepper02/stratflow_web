export function FolderOptions({ folders }) {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const options = folders.map((folder) => {
    const names = [folder.name];
    let parent = byId.get(folder.parentId);
    while (parent) {
      names.unshift(parent.name);
      parent = byId.get(parent.parentId);
    }
    return { id: folder.id, path: names.join(' / ') };
  }).sort((a, b) => a.path.localeCompare(b.path));

  return <>
    <option value="">Strategies (root)</option>
    {options.map(({ id, path }) => <option key={id} value={id}>{path}</option>)}
  </>;
}
