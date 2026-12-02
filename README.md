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

## Run on an Ubuntu server with Docker

Use Docker Engine on the server. The container supplies Node.js 24 and serves the built frontend and API on port `3001`. SQLite runs inside the app and stores its data on the `stratflow-data` Docker volume.

### Upload the source

From the project folder on Windows, run the following in PowerShell. Replace `YOUR_USER` and `UBUNTU_HOST` with the SSH username and address you use for the server. Run these same two commands whenever you want to upload an update.

```powershell
tar.exe -czf stratflow.tar.gz package.json package-lock.json vite.config.js client server shared
scp stratflow.tar.gz YOUR_USER@UBUNTU_HOST:~/
```

This archive contains the source and public assets, including custom map images. Your server database stays in its Docker volume.

### First run

Connect over SSH, then unpack the source on Ubuntu.

```bash
mkdir -p ~/stratflow
tar -xzf ~/stratflow.tar.gz -C ~/stratflow
cd ~/stratflow
```

Save this as `~/stratflow/Dockerfile`. If you already created this Dockerfile on the server, use the existing file.

```dockerfile
FROM node:24-bookworm-slim
WORKDIR /app

COPY package.json package-lock.json vite.config.js ./
COPY client ./client
COPY server ./server
COPY shared ./shared
RUN npm ci && npm run build && npm prune --omit=dev
RUN mkdir -p /app/data && chown node:node /app/data

ENV HOST=0.0.0.0
ENV PORT=3001
ENV DATABASE_PATH=/app/data/stratflow.sqlite
USER node
EXPOSE 3001
CMD ["node", "server/start.js", "--serve-client"]
```

Build the image and start the container. The restart policy brings the container back after a server reboot.

```bash
docker build -t stratflow .
docker run -d --name stratflow --restart unless-stopped \
  -p 3001:3001 -v stratflow-data:/app/data stratflow
```

Run `curl -fsS http://127.0.0.1:3001/api/health` on Ubuntu. A healthy server returns `{"status":"ok"}`. For a home server, forward TCP `3001` on your router to the Ubuntu server's LAN address. For a VPS, allow inbound TCP `3001` in the provider firewall. From a phone with Wi-Fi off, open `http://YOUR_PUBLIC_IP:3001`. The app currently has no sign-in, so anyone who can reach it can edit or delete strategies. [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)

### Update an existing Docker deployment

1. Upload a fresh archive from Windows using the commands above. On Ubuntu, build from a fresh directory while the current container is still serving traffic. This also picks up new map assets and schema migrations.

   ```bash
   stratflow_build=$(mktemp -d)
   tar -xzf ~/stratflow.tar.gz -C "$stratflow_build" &&
     cp ~/stratflow/Dockerfile "$stratflow_build/Dockerfile" &&
     docker build -t stratflow "$stratflow_build"
   ```

2. Confirm which data mount the current container uses. The commands below assume the named volume `stratflow-data` and public port `3001`. If your deployment uses a different volume, bind mount, or port binding, reuse those settings when you recreate the container.

   ```bash
   docker inspect stratflow --format '{{range .Mounts}}{{println .Type .Name .Source .Destination}}{{end}}'
   docker port stratflow
   ```

3. Once the build succeeds, stop the old container and back up the SQLite volume before the new version starts. The archive listing should include `./stratflow.sqlite`. If the backup fails, run `docker start stratflow` to bring the existing site back while you fix the backup.

   ```bash
   docker stop stratflow
   stratflow_backup="$HOME/stratflow-data-$(date +%Y%m%d-%H%M%S).tar.gz"
   docker run --rm --user 0 --entrypoint tar \
     -v stratflow-data:/source:ro stratflow -czf - -C /source . > "$stratflow_backup"
   tar -tzf "$stratflow_backup"
   ```

4. Replace the stopped container, reusing the same data volume. Stratflow applies pending migrations when it opens the database. Wait for the listening message in the logs, then open an existing strategy to confirm your data is present. [Docker volumes](https://docs.docker.com/engine/storage/volumes/)

   ```bash
   docker rm stratflow
   docker run -d --name stratflow --restart unless-stopped \
     -p 3001:3001 -v stratflow-data:/app/data stratflow
   docker logs --tail 50 stratflow
   curl -fsS http://127.0.0.1:3001/api/health
   ```

For day-to-day operation, use `docker stop stratflow`, `docker start stratflow`, or `docker logs -f stratflow`.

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
