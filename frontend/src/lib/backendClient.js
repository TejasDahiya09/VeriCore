import { supabase } from './supabaseClient';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

async function getAccessToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || null;
}

async function backendFetch(path, options = {}) {
  const token = await getAccessToken();
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : await response.text().catch(() => '');

  if (!response.ok) {
    const message = payload && typeof payload === 'object' ? payload.message || payload.error : payload;
    throw new Error(message || `Request failed with status ${response.status}`);
  }

  return payload;
}

export { apiBaseUrl, getAccessToken, backendFetch };
export default backendFetch;
