const TOKEN_KEY = 'lms_sulthan_token_v2';
const GAS_OVERRIDE_KEY = 'lms_sulthan_gas_url_override';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getGasUrlOverride() {
  return localStorage.getItem(GAS_OVERRIDE_KEY) || '';
}

export function setGasUrlOverride(url) {
  const clean = String(url || '').trim();
  if (clean) localStorage.setItem(GAS_OVERRIDE_KEY, clean);
  else localStorage.removeItem(GAS_OVERRIDE_KEY);
}

export function getApiEndpoint() {
  const override = getGasUrlOverride();
  if (override) return override;
  const envUrl = import.meta.env.VITE_GAS_WEBAPP_URL;
  if (envUrl && String(envUrl).trim()) return String(envUrl).trim();
  return '/api';
}

export function isDirectGasMode() {
  return getApiEndpoint().startsWith('http');
}

export async function apiCall(action, payload = {}, opts = {}) {
  const endpoint = getApiEndpoint();
  const token = opts.token !== undefined ? opts.token : getStoredToken();
  const body = JSON.stringify({ action, token, payload });

  const target = endpoint.startsWith('http')
    ? endpoint
    : `${endpoint}?action=${encodeURIComponent(action)}`;

  const res = await fetch(target, {
    method: 'POST',
    // text/plain prevents CORS preflight when calling Google Apps Script Web App directly
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body,
    redirect: 'follow',
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    const looksHtml = /^\s*</.test(text);
    const msg = looksHtml
      ? 'Endpoint backend (/api) belum aktif atau variabel GAS_WEBAPP_URL belum diatur di Cloudflare.'
      : 'Respon server tidak valid. Pastikan endpoint backend Google Apps Script berjalan normal.';
    const err = new Error(msg);
    err.code = 'BACKEND_NOT_CONFIGURED';
    err.status = res.status;
    throw err;
  }

  if (!json.ok) {
    const err = new Error(json.error || 'Terjadi kesalahan pada server.');
    err.status = json.status || res.status;
    if (String(json.error || '').includes('GAS_WEBAPP_URL')) {
      err.code = 'BACKEND_NOT_CONFIGURED';
    }
    throw err;
  }
  return json.data;
}

export async function testGasEndpoint(url) {
  const clean = String(url || '').trim();
  if (!clean) throw new Error('Masukkan URL Web App Google Apps Script.');
  const target = `${clean}${clean.includes('?') ? '&' : '?'}action=health`;
  const res = await fetch(target, { method: 'GET', redirect: 'follow' });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('URL tidak mengembalikan JSON valid. Pastikan deploy Apps Script Web App diset "Anyone".');
  }
  if (!json.ok) throw new Error(json.error || 'Endpoint gagal merespon.');
  return json.data;
}

export async function apiGet(action) {
  const endpoint = getApiEndpoint();
  const target = `${endpoint}${endpoint.includes('?') ? '&' : '?'}action=${encodeURIComponent(action)}`;
  const res = await fetch(target, { method: 'GET', redirect: 'follow' });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Request gagal.');
  return json.data;
}
