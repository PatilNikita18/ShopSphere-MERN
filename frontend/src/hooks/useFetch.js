import { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api.js';
export function useFetch(path, deps = []) {
  const [state, set] = useState({ data: null, loading: !!path, error: null });
  const load = useCallback(() => {
    if (!path) return; set(s => ({ ...s, loading: true, error: null }));
    api.get(path).then(data => set({ data, loading: false, error: null })).catch(error => set({ data: null, loading: false, error }));
  }, [path]);
  useEffect(load, [load, ...deps]);
  return { ...state, reload: load };
}
