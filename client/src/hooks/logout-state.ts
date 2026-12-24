// Keep the sign-out barrier across iOS suspension and page history restores.
// Only an explicit successful login, registration or demo can lift it.
const key = 'pastry-logout-pending';
let memory: string | null = null;
const listeners = new Set<() => void>();
let closing: Promise<void> | undefined;

export function logoutState() {
  try { return localStorage.getItem(key); } catch { return memory; }
}

export function setLogoutState(value: '1' | 'en' | 'done' | null) {
  memory = value;
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch { /* Storage unavailable: keep this window signed out. */ }
  listeners.forEach(notify => notify());
}

export function subscribeLogout(notify: () => void) {
  listeners.add(notify);
  window.addEventListener('storage', notify);
  window.addEventListener('pageshow', notify);
  document.addEventListener('visibilitychange', notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener('storage', notify);
    window.removeEventListener('pageshow', notify);
    document.removeEventListener('visibilitychange', notify);
  };
}

export async function finishLogout() {
  if (closing) return closing;
  const state = logoutState();
  if (!state || state === 'done') return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  closing = fetch('/api/auth/logout', {
    method: 'POST', credentials: 'include', cache: 'no-store', keepalive: true,
    signal: controller.signal, redirect: 'error',
  }).then(async response => {
    if (!response.ok || (await response.json()).message !== 'Logged out') throw new Error('Logout failed');
    if (logoutState() === state) setLogoutState('done');
  }).finally(() => {
    clearTimeout(timeout);
    closing = undefined;
  });
  return closing;
}
