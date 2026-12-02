# Stratflow

Stratflow is a self-hosted JavaScript app for creating Counter-Strike strategy flowcharts. The left explorer supports nested strategy folders. Use **+ Folder** to create a folder and **Move** next to a strategy to move it. Use the button next to the Stratflow wordmark to collapse or reopen the explorer.

In the editor, use **+** to add a game state and the trash button to delete the selected state and its transitions. Use the pen beside the strategy title or on a node to rename it in place. **Save** writes the strategy name and flowchart together to SQLite. Edits made during a save remain pending for the next save.

If a newer revision is saved in another tab, **Reload saved version** fetches it and asks before discarding your draft.

Click once to select a game state. Double-click it, or press Enter while it has keyboard focus, to open its map. Drag player circles on the image and use the eyedropper to change the selected player's color. Red marks enemies. Use the marker tool to choose a drawing color and line weight, then drag on the map. Use **×** to stop drawing. Turn on the eraser and click or drag over any stroke to remove the full stroke. **Save** stores the players and drawings with the game state. The duplicate button copies the selected game state's players and drawings into a new state.

Open **+** on the map toolbar to add players, smokes, flashbangs, molotovs, and HE grenades. Drag a utility marker to move it. To resize it, select it and drag its edge or orange handle. The trash button removes the selected marker. **Save** keeps utility positions and sizes with the game state.

Use **Map note** on the toolbar to write a note for the current game state. The transition buttons show the linked state and condition. Incoming transitions are on the left and outgoing transitions are on the right. Selecting one opens the linked map and keeps your draft changes available to save.

## Run locally

Use Node.js 24. The version in `.node-version` is the project pin.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. Vite forwards `/api` to the Node server on `127.0.0.1:3001`. `GET /api/health` returns `{ "status": "ok" }`. `PORT` overrides the API port for both processes.

```sh
npm test
npm run build
npm start
```

The production start command serves the build and API from `http://127.0.0.1:3001`. Set `HOST` and `PORT` to override the listener. Use the default host for local access.

The server creates `data/stratflow.sqlite` in the project directory and applies pending migrations at startup. Set `DATABASE_PATH` to use a different file. Relative overrides resolve from the server's working directory. Keep this file on a persistent volume when deploying.

## Module boundaries

| Path | Responsibility |
| --- | --- |
| `client/` | React strategy explorer, create form, and strategy detail route. |
| `client/src/flow/` | React Flow canvas, transition inspector, and player map. The editor updates the shared graph document. |
| `server/api.js` | API routes and request validation. |
| `server/strategy-store.js` | SQLite connection, migrations, and strategy queries using Node's built-in `node:sqlite` module. |
| `server/map-catalog.js` | Supported map IDs and image URLs. Training Yard and Canal Depot are fictional test layouts. |
| `server/start.js` | Server startup and optional production client serving. |
| `shared/contracts.js` | Record types, graph version, empty graph factory, and request validators for both runtimes. |
| `shared/fixtures.js` | Shared example with one branch and distinct player positions in two nodes. `training-yard` is a fixture map ID for the map catalog. |

## Strategy API

Lists and detail records are returned directly as JSON. Send `Content-Type: application/json` for creates and updates. The request body limit is 1 MiB.

| Method and path | Body | Success |
| --- | --- | --- |
| `GET /api/maps` | | `200`, array of maps |
| `GET /api/folders` | | `200`, array of folders |
| `POST /api/folders` | `{ name, parentId? }` | `201`, folder with its parent ID |
| `GET /api/strategies` | | `200`, array of strategy summaries ordered by most recently updated first |
| `POST /api/strategies` | `{ name, mapId, folderId? }` | `201`, strategy with an empty graph, revision `1`, and a `Location` header |
| `GET /api/strategies/:id` | | `200`, full strategy |
| `PUT /api/strategies/:id` | `{ name, expectedRevision, graph }` | `200`, full strategy with incremented revision |
| `PATCH /api/strategies/:id/folder` | `{ folderId }` | `200`, strategy summary. Use `null` to move to the root. |
| `DELETE /api/strategies/:id` | | `204`, empty body |

Errors use `{ error: { code, message, issues? } }`. Use `400 INVALID_REQUEST` for invalid input, `404 NOT_FOUND` for missing strategy IDs, and `409 REVISION_CONFLICT` for stale updates. Validation issues have a `path` and `message`. The server generates strategy IDs and ISO 8601 UTC timestamps. It trims strategy names before saving and checks and increments revisions atomically. Multiple strategies may use the same map, and `mapId` is immutable after creation.

Graph node and edge IDs are unique within their respective lists. Player IDs are unique within each node. Names, titles, labels, and conditions must contain non-whitespace text. Node coordinates are finite graph-space values. Player coordinates are normalized to the displayed map image, with `(0, 0)` at the top-left and `(1, 1)` at the bottom-right. Edges may form cycles or share endpoints and must reference existing nodes in the same graph. The current graph schema version is `1`.
