import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchCurrentUser, loginRequest, setAuthToken } from '../services/api';

const TOKEN_STORAGE_KEY = 'smartcity_auth_token';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    try {
      return sessionStorage.getItem(TOKEN_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(Boolean(token));
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const clearSession = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Validate any stored token on mount
  useEffect(() => {
    if (!token) {
      setAuthToken(null);
      setCheckingSession(false);
      return;
    }

    setAuthToken(token);
    const controller = new AbortController();

    fetchCurrentUser(controller.signal)
      .then((verifiedUser) => {
        if (controller.signal.aborted) return;
        setUser(verifiedUser);
        setCheckingSession(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        clearSession();
        setCheckingSession(false);
      });

    return () => controller.abort();
  }, [token, clearSession]);

  const login = useCallback(async (username, password) => {
    const res = await loginRequest(username, password);
    const nextToken = res.access_token;
    setAuthToken(nextToken);
    setToken(nextToken);
    setUser(res.user);
    try {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    } catch {
      // Ignore storage errors
    }
    setAuthModalOpen(false);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(user && token),
    isAdmin: Boolean(user && user.role === 'admin' && user.is_approved),
    isOwner: Boolean(user && user.is_owner && user.is_approved),
    canTriggerPipeline: Boolean(
      user &&
        user.is_approved &&
        (user.is_owner || user.can_trigger_pipeline)
    ),
    checkingSession,
    authModalOpen,
    openAuthModal: () => setAuthModalOpen(true),
    closeAuthModal: () => setAuthModalOpen(false),
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
