// Minimal Cloud Firestore client for the server, using the Firebase service account (no packages).
// Every document stores its data as one JSON string in the field `json`, which keeps the code simple.
// Set FIREBASE_SERVICE_ACCOUNT to the full service account JSON (one line) in .env or Vercel.
import { createSign } from 'node:crypto';

const SCOPE = 'https://www.googleapis.com/auth/datastore';
let account = null;
let token = null; // { value, expiresAt }

function serviceAccount() {
  if (account) return account;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set. Add the service account JSON to .env (or Vercel).');
  try {
    account = JSON.parse(raw);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON.');
  }
  if (!account.client_email || !account.private_key || !account.project_id) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT is missing client_email, private_key or project_id.');
  }
  return account;
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');

async function accessToken() {
  if (token && token.expiresAt - 60_000 > Date.now()) return token.value;
  const sa = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: sa.client_email, scope: SCOPE, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${head}.${claims}`);
  const assertion = `${head}.${claims}.${signer.sign(sa.private_key, 'base64url')}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw new Error(`Firebase sign-in failed: ${data.error_description || res.status}`);
  token = { value: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return token.value;
}

function docUrl(path, query = '') {
  const { project_id: pid } = serviceAccount();
  return `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents/${path}${query}`;
}

async function call(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${await accessToken()}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (res.status === 404 && method === 'GET') return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Firestore ${method} failed (${res.status}): ${data.error?.message || 'unknown error'}`);
  return data;
}

// Reads one document's JSON payload, or null if it does not exist.
export async function getJson(path) {
  const doc = await call('GET', docUrl(path));
  if (!doc) return null;
  return JSON.parse(doc.fields?.json?.stringValue || 'null');
}

// Creates or replaces one document with a JSON payload.
export async function setJson(path, value) {
  const text = JSON.stringify(value);
  if (Buffer.byteLength(text) > 900_000) throw new Error(`Document ${path} is too large for Firestore (keep it under 1 MB).`);
  await call('PATCH', docUrl(path), { fields: { json: { stringValue: text } } });
}

// Lists every document in a collection: [{ id, json }].
export async function listJson(path) {
  const out = [];
  let pageToken = '';
  do {
    const data = await call('GET', docUrl(path, `?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`));
    for (const d of data?.documents || []) {
      out.push({ id: d.name.split('/').pop(), json: JSON.parse(d.fields?.json?.stringValue || 'null') });
    }
    pageToken = data?.nextPageToken || '';
  } while (pageToken);
  return out;
}

export async function deleteDoc(path) {
  await call('DELETE', docUrl(path));
}
