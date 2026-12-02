import express from 'express';
import { validateCreateFolder, validateCreateStrategy, validateMoveStrategy, validateUpdateStrategy } from '../shared/contracts.js';
import { maps } from './map-catalog.js';

const mapIds = new Set(maps.map(({ id }) => id));

function sendError(response, status, code, message, issues) {
  return response.status(status).json({ error: { code, message, issues } });
}

function invalidRequest(response, issues) {
  return sendError(response, 400, 'INVALID_REQUEST', 'The strategy request is invalid.', issues);
}

function strategyNotFound(response) {
  return sendError(response, 404, 'NOT_FOUND', 'Strategy not found.');
}

export function createApi(store) {
  const api = express.Router();
  const parseJson = express.json({ limit: '1mb' });

  api.get('/health', (_request, response) => response.json({ status: 'ok' }));
  api.get('/maps', (_request, response) => response.json(maps));
  api.get('/strategies', (_request, response) => response.json(store.list()));
  api.get('/folders', (_request, response) => response.json(store.listFolders()));

  function checkFolder(issues, id, path) {
    if (!issues.length && id != null && !store.hasFolder(id)) issues.push({ path, message: 'Folder not found.' });
  }

  api.post('/folders', parseJson, (request, response) => {
    const issues = validateCreateFolder(request.body);
    checkFolder(issues, request.body?.parentId, 'parentId');
    if (issues.length) return invalidRequest(response, issues);

    const folder = store.createFolder(request.body);
    if (!folder) return sendError(response, 409, 'FOLDER_EXISTS', 'A folder with that name already exists here.');
    return response.status(201).json(folder);
  });

  api.post('/strategies', parseJson, (request, response) => {
    const issues = validateCreateStrategy(request.body, mapIds);
    checkFolder(issues, request.body?.folderId, 'folderId');
    if (issues.length) return invalidRequest(response, issues);

    const strategy = store.create(request.body);
    return response.status(201).location(`/api/strategies/${strategy.id}`).json(strategy);
  });

  api.patch('/strategies/:id/folder', parseJson, (request, response) => {
    const issues = validateMoveStrategy(request.body);
    checkFolder(issues, request.body?.folderId, 'folderId');
    if (issues.length) return invalidRequest(response, issues);

    const strategy = store.move(request.params.id, request.body.folderId);
    return strategy ? response.json(strategy) : strategyNotFound(response);
  });

  api.get('/strategies/:id', (request, response) => {
    const strategy = store.get(request.params.id);
    return strategy ? response.json(strategy) : strategyNotFound(response);
  });

  api.put('/strategies/:id', parseJson, (request, response) => {
    const issues = validateUpdateStrategy(request.body);
    if (issues.length) return invalidRequest(response, issues);

    const result = store.update(request.params.id, request.body);
    if (result.status === 'missing') return strategyNotFound(response);
    if (result.status === 'conflict') {
      return sendError(response, 409, 'REVISION_CONFLICT', 'A newer version of this strategy is already saved.');
    }

    return response.json(result.strategy);
  });

  api.delete('/strategies/:id', (request, response) => (
    store.delete(request.params.id) ? response.status(204).end() : strategyNotFound(response)
  ));

  api.use((_request, response) => sendError(response, 404, 'NOT_FOUND', 'API route not found.'));

  api.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.status === 413) return sendError(response, 413, 'INVALID_REQUEST', 'Request body exceeds 1 MiB.');
    if (error.status === 415) return sendError(response, 415, 'INVALID_REQUEST', 'Unsupported JSON encoding.');
    if (error.status === 400) return sendError(response, 400, 'INVALID_REQUEST', 'The request could not be read.');

    console.error(error);
    return sendError(response, 500, 'INTERNAL_ERROR', 'The strategy request could not be completed.');
  });

  return api;
}
