import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createEmptyGraph } from '../shared/contracts.js';

const migrations = ['001-create-strategies.sql', '002-create-folders.sql']
  .map((filename) => new URL(`./migrations/${filename}`, import.meta.url));
const summaryColumns = 'id, name, map_id AS mapId, folder_id AS folderId, revision, created_at AS createdAt, updated_at AS updatedAt';
const folderColumns = 'id, name, parent_id AS parentId';
const detailColumns = `${summaryColumns}, graph`;

function writeTransaction(db, write) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = write();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

function migrate(db) {
  writeTransaction(db, () => {
    const { user_version: version } = db.prepare('PRAGMA user_version').get();
    if (version > migrations.length) {
      throw new Error(`Unsupported database version ${version}.`);
    }

    for (let index = version; index < migrations.length; index += 1) {
      db.exec(readFileSync(migrations[index], 'utf8'));
      db.exec(`PRAGMA user_version = ${index + 1}`);
    }
  });
}

function decodeStrategy(row) {
  return row && { ...row, graph: JSON.parse(row.graph) };
}

function encodeGraph({ schemaVersion, nodes, edges }) {
  return JSON.stringify({
    schemaVersion,
    nodes: nodes.map(({ id, title, x, y, players, strokes, utilities, note }) => ({
      id, title, x, y, note,
      players: players.map(({ id, label, x, y, color }) => ({ id, label, x, y, color })),
      strokes: strokes?.map(({ id, color, weight, points }) => ({ id, color, weight,
        points: points.map(({ x, y }) => ({ x, y })) })),
      utilities: utilities?.map(({ id, type, x, y, size }) => ({ id, type, x, y, size })),
    })),
    edges: edges.map(({ id, sourceNodeId, targetNodeId, condition }) => ({ id, sourceNodeId, targetNodeId, condition })),
  });
}

export function openStrategyStore(databasePath) {
  if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });

  const db = new DatabaseSync(databasePath, { timeout: 5000 });

  try {
    migrate(db);

    const list = db.prepare(`SELECT ${summaryColumns} FROM strategies ORDER BY updated_at DESC, id`);
    const get = db.prepare(`SELECT ${detailColumns} FROM strategies WHERE id = ?`);
    const exists = db.prepare('SELECT 1 FROM strategies WHERE id = ?');
    const listFolders = db.prepare(`SELECT ${folderColumns} FROM folders ORDER BY name COLLATE NOCASE, id`);
    const folderExists = db.prepare('SELECT 1 FROM folders WHERE id = ?');
    const insertFolder = db.prepare(`INSERT INTO folders (id, name, parent_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING RETURNING ${folderColumns}`);
    const move = db.prepare(`UPDATE strategies SET folder_id = ? WHERE id = ? RETURNING ${summaryColumns}`);
    const insert = db.prepare(`
      INSERT INTO strategies (id, name, map_id, folder_id, revision, created_at, updated_at, graph)
      VALUES (?, ?, ?, ?, 1, ?, ?, ?) RETURNING ${detailColumns}
    `);
    const update = db.prepare(`
      UPDATE strategies SET name = ?, graph = ?, updated_at = ?, revision = revision + 1
      WHERE id = ? AND revision = ? RETURNING ${detailColumns}
    `);
    const remove = db.prepare('DELETE FROM strategies WHERE id = ?');

    return {
      list: () => list.all(),
      get: (id) => decodeStrategy(get.get(id)),
      listFolders: () => listFolders.all(),
      hasFolder: (id) => Boolean(folderExists.get(id)),
      createFolder({ name, parentId = null }) {
        return insertFolder.get(randomUUID(), name.trim(), parentId);
      },
      move: (id, folderId) => move.get(folderId, id),
      create({ name, mapId, folderId = null }) {
        const now = new Date().toISOString();
        return decodeStrategy(insert.get(randomUUID(), name.trim(), mapId, folderId, now, now, encodeGraph(createEmptyGraph())));
      },
      update(id, { name, expectedRevision, graph }) {
        const encodedGraph = encodeGraph(graph);
        return writeTransaction(db, () => {
          const row = update.get(name.trim(), encodedGraph, new Date().toISOString(), id, expectedRevision);
          if (row) return { status: 'updated', strategy: decodeStrategy(row) };

          return { status: exists.get(id) ? 'conflict' : 'missing' };
        });
      },
      delete: (id) => remove.run(id).changes === 1,
      close: () => db.close(),
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
