/**
 * Privacy status (054 T019): what the signed-in person still has to be asked, kept in one place so
 * AppNavigator can hold the first-open screens and the place-check (T021) can ask again.
 *
 * `due` is the server's list, in the order to ask (`findability`, `livesIn`, `hiddenDetails`).
 * Unreadable or offline reads leave `due` empty: the app opens and the question comes at the
 * next opening. Nothing here is ever allowed to block the app or the capture of a memory.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { getPrivacy } from '../services/PrivacyChoicesService';

const PrivacyStatusContext = createContext({
  due: [],
  status: null,
  refresh: async () => {},
  apply: () => {},
});

export function PrivacyStatusProvider({ children }) {
  const { isAuthenticated, accessToken } = useAuth();
  const [status, setStatus] = useState(null);
  const generation = useRef(0);
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;

  const refresh = useCallback(async () => {
    const mine = ++generation.current;
    try {
      const body = await getPrivacy(tokenRef.current);
      if (mine === generation.current) setStatus(body || null);
    } catch {
      // Unreadable or offline: show nothing, open the app, ask at the next opening.
      if (mine === generation.current) setStatus(null);
    }
  }, []);

  const apply = useCallback((body) => {
    generation.current += 1;
    setStatus(body || null);
  }, []);

  useEffect(() => {
    if (isAuthenticated && accessToken) {
      refresh();
    } else {
      generation.current += 1;
      setStatus(null);
    }
  }, [isAuthenticated, accessToken, refresh]);

  const due = useMemo(() => (Array.isArray(status?.due) ? status.due : []), [status]);
  const value = useMemo(() => ({ due, status, refresh, apply }), [due, status, refresh, apply]);

  return <PrivacyStatusContext.Provider value={value}>{children}</PrivacyStatusContext.Provider>;
}

export const usePrivacyStatus = () => useContext(PrivacyStatusContext);
