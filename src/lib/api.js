import { auth } from '../firebase';

async function getAuthHeaders(isFormData = false) {
  const user = auth.currentUser;
  const headers = {};
  if (!isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (user) {
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function apiRequest(path, { method = 'GET', body = null, isFormData = false } = {}) {
  const headers = await getAuthHeaders(isFormData);
  const res = await fetch(path, {
    method,
    headers,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // keep default message
    }
    throw new Error(detail);
  }
  return res.json();
}

export async function apiDownload(path, filename) {
  const headers = await getAuthHeaders(true);
  const res = await fetch(path, { method: 'GET', headers });
  if (!res.ok) {
    let detail = `Download failed (${res.status})`;
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
