const API_BASE = import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8000';

async function parseErrorMessage(response) {
  try {
    const body = await response.json();
    if (Array.isArray(body.detail)) {
      return body.detail.map(d => d.msg).join(' ');
    }
    if (typeof body.detail === 'string') {
      return body.detail;
    }
  } catch {
    // response body was not JSON, fall through to the generic message
  }
  return 'Something went wrong. Please try again.';
}

export class ApiError extends Error {}

export function imageUrl(path) {
  if (!path) return '';
  return `${API_BASE}${path}`;
}

export async function getConfig() {
  const res = await fetch(`${API_BASE}/api/config`);
  if (!res.ok) throw new ApiError(await parseErrorMessage(res));
  return res.json();
}

export async function listScans() {
  const res = await fetch(`${API_BASE}/api/scans`);
  if (!res.ok) throw new ApiError(await parseErrorMessage(res));
  return res.json();
}

export async function getScan(id) {
  const res = await fetch(`${API_BASE}/api/scans/${id}`);
  if (!res.ok) throw new ApiError(await parseErrorMessage(res));
  return res.json();
}

export async function createScan({ patientName, dateOfBirth, patientNote, imageFile }) {
  const form = new FormData();
  form.append('patient_name', patientName);
  form.append('date_of_birth', dateOfBirth);
  form.append('patient_note', patientNote || '');
  form.append('image', imageFile);

  let res;
  try {
    res = await fetch(`${API_BASE}/api/scans`, { method: 'POST', body: form });
  } catch {
    throw new ApiError(
      'Could not reach the server. Please check your connection and try again.'
    );
  }
  if (!res.ok) throw new ApiError(await parseErrorMessage(res));
  return res.json();
}

export async function overrideScan(id, { overrideLabel, overrideNote }) {
  let res;
  try {
    res = await fetch(`${API_BASE}/api/scans/${id}/override`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ override_label: overrideLabel, override_note: overrideNote })
    });
  } catch {
    throw new ApiError(
      'Could not reach the server. Please check your connection and try again.'
    );
  }
  if (!res.ok) throw new ApiError(await parseErrorMessage(res));
  return res.json();
}
