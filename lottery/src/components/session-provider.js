'use client';

import { createContext, useContext, useEffect, useState } from 'react';

const WriteAccess = createContext(false);
const REFRESH_INTERVAL = 5 * 60 * 1000;

export function SessionProvider({ children, initialCanWrite }) {
  const [canWrite, setCanWrite] = useState(initialCanWrite);

  useEffect(() => {
    let active = true;
    let pending = false;

    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const response = await fetch('/api/auth/refresh', { method: 'POST', cache: 'no-store' });
        if (active && response.status === 401) window.location.replace('/login');
        if (response.ok) {
          const session = await response.json();
          if (active) setCanWrite(session.canWrite === true);
        }
      } catch {
        // A temporary network failure can be retried when the browser reconnects.
      } finally {
        pending = false;
      }
    }

    refresh();
    const interval = window.setInterval(refresh, REFRESH_INTERVAL);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('online', refresh);
    };
  }, []);

  return <WriteAccess.Provider value={canWrite}>{children}</WriteAccess.Provider>;
}

export function useCanWrite() {
  return useContext(WriteAccess);
}
