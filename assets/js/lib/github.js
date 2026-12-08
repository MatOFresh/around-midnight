// Accès au dépôt GitHub qui stocke le site : lecture des contenus, publication en un seul envoi.
const API = 'https://api.github.com';

export function bytesToBase64(bytes) {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  return btoa(bin);
}
export function base64ToBytes(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const textToBase64 = (text) => bytesToBase64(new TextEncoder().encode(text));
export const base64ToText = (b64) => new TextDecoder().decode(base64ToBytes(b64));

export class GitHubError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function call(path, { method = 'GET', body, token } = {}) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  } catch (e) {
    throw new GitHubError(0, 'Connexion à GitHub impossible. Vérifiez votre accès à Internet.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new GitHubError(res.status, (data && data.message) || `Erreur GitHub ${res.status}`);
  return data;
}

const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

/** Lecture sans identification (dépôt public). Renvoie null si le fichier n'existe pas. */
export async function readPublicText(repo, path) {
  try {
    const d = await call(`/repos/${repo.owner}/${repo.name}/contents/${enc(path)}?ref=${encodeURIComponent(repo.branch)}`);
    return d && d.content ? base64ToText(d.content) : null;
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}

export class GitHub {
  constructor(repo, token) {
    this.repo = repo;
    this.token = token;
    this.base = `/repos/${repo.owner}/${repo.name}`;
  }

  call(path, opts = {}) { return call(this.base + path, { ...opts, token: this.token }); }

  /** Vérifie que le jeton donne bien le droit d'écrire dans le dépôt. */
  async canWrite() {
    const d = await this.call('');
    return Boolean(d && d.permissions && d.permissions.push);
  }

  async readText(path) {
    try {
      const d = await this.call(`/contents/${enc(path)}?ref=${encodeURIComponent(this.repo.branch)}`);
      if (d && d.content) return base64ToText(d.content);
      if (d && d.sha) { // fichier de plus d'1 Mo : passer par l'objet
        const blob = await this.call(`/git/blobs/${d.sha}`);
        return base64ToText(blob.content);
      }
      return null;
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  }

  async readJSON(path, fallback) {
    const text = await this.readText(path);
    if (text == null) return fallback;
    try { return JSON.parse(text); } catch (e) { return fallback; }
  }

  /**
   * Publie plusieurs fichiers en une seule modification.
   * files : [{ path, base64 }] ou [{ path, text }] · remove : chemins à supprimer
   */
  async commit(message, files, remove = [], onProgress = () => {}) {
    const total = files.length;
    const tree = [];
    for (let i = 0; i < total; i++) {
      const f = files[i];
      onProgress(i, total, f.path);
      // base64 peut être une fonction : le fichier n'est alors converti qu'au moment de son envoi (mémoire épargnée)
      const content = typeof f.base64 === 'function' ? await f.base64() : (f.base64 != null ? f.base64 : textToBase64(f.text));
      const blob = await this.call('/git/blobs', { method: 'POST', body: { content, encoding: 'base64' } });
      tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    onProgress(total, total, '');
    for (let attempt = 0; attempt < 3; attempt++) {
      const ref = await this.call(`/git/ref/heads/${enc(this.repo.branch)}`);
      const head = ref.object.sha;
      const parent = await this.call(`/git/commits/${head}`);
      // On ne demande la suppression que des fichiers réellement présents : GitHub refuse tout le reste.
      let gone = [];
      if (remove.length) {
        const now = await this.call(`/git/trees/${parent.tree.sha}?recursive=1`);
        const present = new Set((now.tree || []).map((t) => t.path));
        gone = [...new Set(remove)].filter((path) => present.has(path)).map((path) => ({ path, mode: '100644', type: 'blob', sha: null }));
      }
      if (!tree.length && !gone.length) return head; // rien à changer
      const made = await this.call('/git/trees', { method: 'POST', body: { base_tree: parent.tree.sha, tree: [...tree, ...gone] } });
      const commit = await this.call('/git/commits', { method: 'POST', body: { message, tree: made.sha, parents: [head] } });
      try {
        await this.call(`/git/refs/heads/${enc(this.repo.branch)}`, { method: 'PATCH', body: { sha: commit.sha } });
        return commit.sha;
      } catch (e) {
        if (e.status !== 422 || attempt === 2) throw e; // quelqu'un a publié entre-temps : on recommence sur la nouvelle base
      }
    }
    return null;
  }
}
