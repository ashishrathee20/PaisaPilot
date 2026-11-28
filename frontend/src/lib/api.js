import axios from "axios";

// Single source of truth for the backend address.
// Set VITE_API_URL in frontend/.env (see .env.example) for staging/production builds.
export const API_ORIGIN = (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/+$/, "");
export const API_BASE = `${API_ORIGIN}/api`;

// The token lives in localStorage ("Remember me") or sessionStorage (this tab only).
export const getToken = () => localStorage.getItem("token") || sessionStorage.getItem("token");

export const authHeaders = () => {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const clearStoredAuth = () => {
  for (const store of [localStorage, sessionStorage]) {
    store.removeItem("token");
    store.removeItem("user");
  }
};

// If the server says our token is invalid or expired, sign out cleanly and go to login
// instead of leaving the user on a page full of failed requests.
let installed = false;
export function installAuthInterceptor() {
  if (installed) return;
  installed = true;
  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      const status = error?.response?.status;
      const url = error?.config?.url || "";
      const isOurApi = url.startsWith(API_ORIGIN);
      const isAuthAttempt = /\/user\/(login|register|password)$/.test(url);
      if (status === 401 && isOurApi && !isAuthAttempt && getToken()) {
        clearStoredAuth();
        if (window.location.pathname !== "/login") window.location.assign("/login");
      }
      return Promise.reject(error);
    },
  );
}
