import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { API_BASE, authHeaders } from "./api";

/**
 * GET a JSON endpoint with loading / error state and a reload function.
 * Previous data stays visible while reloading (no flicker), and responses from stale
 * requests (after a reload, a param change or unmount) are discarded.
 *   const { data, error, loading, reload } = useApi("/budgets", (body) => body.data);
 */
export function useApi(path, select = (body) => body?.data ?? body, { params } = {}) {
  const [nonce, setNonce] = useState(0);
  const requestKey = `${path}?${params ? JSON.stringify(params) : ""}#${nonce}`;
  const [state, setState] = useState({ key: null, data: null, error: "" });

  useEffect(() => {
    const controller = new AbortController();
    axios
      .get(`${API_BASE}${path}`, { headers: authHeaders(), params, signal: controller.signal })
      .then((res) => setState({ key: requestKey, data: select(res.data), error: "" }))
      .catch((err) => {
        if (axios.isCancel(err)) return;
        setState((s) => ({ key: requestKey, data: s.data, error: err?.response?.data?.message || "Couldn't load this data." }));
      });
    return () => controller.abort();
    // requestKey captures path, params and reloads; `select` is a pure mapper
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data: state.data, error: state.error, loading: state.key !== requestKey, reload };
}
