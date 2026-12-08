import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiCall, getStoredToken, setStoredToken } from '../utils/api';

const LmsContext = createContext(null);

export function LmsProvider({ children }) {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [token, setToken] = useState(getStoredToken());
  const [data, setData] = useState(null);
  const [activeClassId, setActiveClassId] = useState(0);

  const applyBootstrap = useCallback((resData) => {
    if (!resData) return;
    setData(resData);
  }, []);

  const refresh = useCallback(async () => {
    const tk = getStoredToken();
    if (!tk) {
      setData(null);
      setLoading(false);
      return;
    }
    setSyncing(true);
    try {
      const res = await apiCall('bootstrap_data', {}, { token: tk });
      applyBootstrap(res);
    } catch (err) {
      if (err.status === 401) {
        setStoredToken('');
        setToken('');
        setData(null);
      }
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  }, [applyBootstrap]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = async (username, password) => {
    const res = await apiCall('auth_login', { username, password }, { token: '' });
    setStoredToken(res.token);
    setToken(res.token);
    applyBootstrap(res);
    return res;
  };

  const googleSignIn = async (payload) => {
    const res = await apiCall('auth_google_signin', payload, { token: '' });
    setStoredToken(res.token);
    setToken(res.token);
    applyBootstrap(res);
    return res;
  };

  const logout = () => {
    setStoredToken('');
    setToken('');
    setData(null);
    setActiveClassId(0);
  };

  const mutate = async (action, payload = {}) => {
    setSyncing(true);
    try {
      const res = await apiCall(action, payload);
      if (res && res.classes && res.user) {
        applyBootstrap(res);
      } else if (res && res.settings) {
        setData((prev) => (prev ? { ...prev, settings: res.settings } : prev));
      } else if (res && res.notifications) {
        setData((prev) => (prev ? { ...prev, notifications: res.notifications } : prev));
      } else if (res && res.user) {
        setData((prev) => (prev ? { ...prev, user: res.user } : prev));
      }
      return res;
    } finally {
      setSyncing(false);
    }
  };

  const unreadCount = (data?.notifications || []).filter((n) => Number(n.is_read) === 0).length;

  return (
    <LmsContext.Provider
      value={{
        loading,
        syncing,
        token,
        data,
        user: data?.user || null,
        settings: data?.settings || {
          app_name: 'LMS SULTHAN',
          institution_name: 'PGMI - UIN Syarif Hidayatullah Jakarta',
          logo_url: '',
        },
        unreadCount,
        activeClassId,
        setActiveClassId,
        login,
        googleSignIn,
        logout,
        refresh,
        mutate,
      }}
    >
      {children}
    </LmsContext.Provider>
  );
}

export function useLms() {
  const ctx = useContext(LmsContext);
  if (!ctx) throw new Error('useLms must be used inside LmsProvider');
  return ctx;
}
