import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  ApiError,
  TOKEN_STORAGE_KEY,
  authApi,
  getStoredToken,
  registerUnauthorizedHandler,
  setStoredToken,
} from "../services/api";
import type { Doctor, User, UserRole } from "../types";

interface AuthContextValue {
  user: User | null;
  doctorProfile: Doctor | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  login: (email: string, password: string) => Promise<User>;
  registerPatient: (input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<User>;
  logout: (notice?: string) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const getDashboardPath = (role: UserRole): string => {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "DOCTOR":
      return "/doctor";
    case "PATIENT":
    default:
      return "/patient";
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [doctorProfile, setDoctorProfile] = useState<Doctor | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Monotonic counter prevents stale hydration responses from overwriting newer login/logout state
  const authVersionRef = useRef(0);

  const clearAuth = useCallback((notice?: string) => {
    authVersionRef.current += 1;
    setStoredToken(null);
    setUser(null);
    setDoctorProfile(null);
    if (notice) {
      setSessionNotice(notice);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const version = ++authVersionRef.current;
    const token = getStoredToken();

    if (!token) {
      setUser(null);
      setDoctorProfile(null);
      setIsLoading(false);
      return;
    }

    try {
      const response = await authApi.getMe();
      if (version !== authVersionRef.current) return;
      setUser(response.data.user);
      setDoctorProfile(response.data.doctorProfile ?? null);
    } catch (err) {
      if (version !== authVersionRef.current) return;

      // Only clear session on genuine authentication rejection (401); preserve token on transient 5xx/network errors
      if (err instanceof ApiError && err.status === 401) {
        clearAuth(err.message || "Your session has expired or is invalid. Please sign in again.");
      } else {
        setSessionNotice(
          "Unable to verify your session right now due to a server or network error."
        );
      }
    } finally {
      if (version === authVersionRef.current) {
        setIsLoading(false);
      }
    }
  }, [clearAuth]);

  useEffect(() => {
    registerUnauthorizedHandler((reason?: string) => {
      clearAuth(reason || "Your session expired or was unauthorized. Please sign in again.");
    });
    return () => registerUnauthorizedHandler(null);
  }, [clearAuth]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  // Synchronize auth state if another browser tab logs in, logs out, or clears storage
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== null && event.key !== TOKEN_STORAGE_KEY) {
        return;
      }

      if (!event.newValue) {
        clearAuth("Your session was signed out in another tab. Please sign in again.");
      } else {
        setIsLoading(true);
        void refreshProfile();
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [clearAuth, refreshProfile]);

  const login = async (email: string, password: string): Promise<User> => {
    const version = ++authVersionRef.current;
    setSessionNotice(null);

    const response = await authApi.login({ email, password });
    // Apply only if no logout/newer auth action happened while request was in flight
    if (version === authVersionRef.current) {
      setStoredToken(response.data.token);
      setUser(response.data.user);
      setDoctorProfile(response.data.doctorProfile ?? null);
      setIsLoading(false);
    }
    return response.data.user;
  };

  const registerPatient = async (input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  }): Promise<User> => {
    const version = ++authVersionRef.current;
    setSessionNotice(null);

    const response = await authApi.registerPatient(input);
    if (version === authVersionRef.current) {
      setStoredToken(response.data.token);
      setUser(response.data.user);
      setDoctorProfile(null);
      setIsLoading(false);
    }
    return response.data.user;
  };

  const logout = (notice?: string) => {
    clearAuth(notice);
    if (!notice) {
      setSessionNotice(null);
    }
  };

  const clearSessionNotice = () => {
    setSessionNotice(null);
  };

  const hasToken = Boolean(getStoredToken());

  return (
    <AuthContext.Provider
      value={{
        user,
        doctorProfile,
        isAuthenticated: Boolean(user && hasToken),
        isLoading,
        sessionNotice,
        clearSessionNotice,
        login,
        registerPatient,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
};
