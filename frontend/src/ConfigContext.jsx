import { createContext, useContext, useEffect, useState } from 'react';
import { getConfig } from './api';

const ConfigContext = createContext(null);

const FALLBACK_LABELS = ['no dr', 'mild', 'moderate', 'severe', 'proliferative'];

export function ConfigProvider({ children }) {
  const [config, setConfig] = useState({
    labels: FALLBACK_LABELS,
    descriptions: {},
    loading: true,
    error: null
  });

  useEffect(() => {
    let cancelled = false;
    getConfig()
      .then(data => {
        if (!cancelled) {
          setConfig({ labels: data.labels, descriptions: data.descriptions, loading: false, error: null });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setConfig(prev => ({ ...prev, loading: false, error: 'Could not load severity labels from the server.' }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>;
}

export function useConfig() {
  return useContext(ConfigContext);
}
