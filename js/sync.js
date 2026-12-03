(function (root) {
  'use strict';

  const GIST_FILENAME = 'lonato-ia-sync.json';
  const GITHUB_API = 'https://api.github.com';

  function buildHeaders(token) {
    return {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    };
  }

  /**
   * Recherche un Gist existant contenant lonato-ia-sync.json sur le compte GitHub.
   */
  async function findExistingSyncGist(token) {
    const res = await fetch(`${GITHUB_API}/gists?per_page=100`, {
      headers: buildHeaders(token)
    });
    if (!res.ok) {
      throw new Error(`Erreur GitHub (${res.status}) : vérifiez votre jeton (scope gist).`);
    }
    const list = await res.json();
    const match = (list || []).find((g) => g.files && g.files[GIST_FILENAME]);
    return match ? match.id : null;
  }

  /**
   * Lit le contenu du Gist privé de synchronisation.
   */
  async function fetchRemotePayload(token, gistId) {
    const res = await fetch(`${GITHUB_API}/gists/${encodeURIComponent(gistId)}`, {
      headers: buildHeaders(token),
      cache: 'no-store'
    });
    if (!res.ok) {
      throw new Error(`Impossible de lire le Gist (${res.status}).`);
    }
    const gist = await res.json();
    const file = gist.files && gist.files[GIST_FILENAME];
    if (!file || !file.content) {
      return {};
    }
    try {
      return JSON.parse(file.content);
    } catch {
      return {};
    }
  }

  /**
   * Crée un nouveau Gist privé avec le payload initial.
   */
  async function createSyncGist(token, payload) {
    const res = await fetch(`${GITHUB_API}/gists`, {
      method: 'POST',
      headers: buildHeaders(token),
      body: JSON.stringify({
        description: 'LONATO IA · Synchronisation privée (PC & Téléphone)',
        public: false,
        files: {
          [GIST_FILENAME]: {
            content: JSON.stringify(payload, null, 2)
          }
        }
      })
    });
    if (!res.ok) {
      throw new Error(`Échec de création du Gist (${res.status}).`);
    }
    const data = await res.json();
    return data.id;
  }

  /**
   * Met à jour le Gist privé existant avec les données fusionnées.
   */
  async function pushMergedPayload(token, gistId, mergedPayload) {
    const res = await fetch(`${GITHUB_API}/gists/${encodeURIComponent(gistId)}`, {
      method: 'PATCH',
      headers: buildHeaders(token),
      body: JSON.stringify({
        files: {
          [GIST_FILENAME]: {
            content: JSON.stringify(mergedPayload, null, 2)
          }
        }
      })
    });
    if (!res.ok) {
      throw new Error(`Échec de sauvegarde sur GitHub (${res.status}).`);
    }
    return await res.json();
  }

  /**
   * Synchronisation complète bidirectionnelle (lecture -> fusion -> écriture).
   */
  async function syncWithGitHub(token, gistId, localPayload, mergeFn) {
    let activeGistId = (gistId || '').trim();
    if (!activeGistId) {
      activeGistId = await findExistingSyncGist(token);
    }

    if (!activeGistId) {
      const merged = mergeFn(localPayload, {});
      activeGistId = await createSyncGist(token, merged);
      return { gistId: activeGistId, merged, created: true };
    }

    const remotePayload = await fetchRemotePayload(token, activeGistId);
    const merged = mergeFn(localPayload, remotePayload);
    await pushMergedPayload(token, activeGistId, merged);
    return { gistId: activeGistId, merged, created: false };
  }

  root.LonatoSync = {
    GIST_FILENAME,
    findExistingSyncGist,
    fetchRemotePayload,
    createSyncGist,
    pushMergedPayload,
    syncWithGitHub
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
