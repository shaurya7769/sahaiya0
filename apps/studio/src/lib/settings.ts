// Model provider settings. Keys stay in this browser only: sessionStorage by default, or
// localStorage when the user ticks "remember on this device". They are never written into
// project files or exports.

export type ProviderId = 'anthropic' | 'nvidia' | 'openai' | 'ollama' | 'offline';

export interface ProviderSettings {
  provider: ProviderId;
  anthropicKey: string;
  anthropicModel: string;
  nvidiaKey: string;
  nvidiaModel: string;
  /** Base URL for NVIDIA NIM. Empty = automatic: the dev server's /proxy/nim, or the local helper's /nim on a hosted site. */
  nvidiaBaseUrl: string;
  openaiKey: string;
  openaiModel: string;
  openaiBaseUrl: string;
  ollamaBaseUrl: string;
  ollamaModel: string;
  usdBridgeUrl: string;
  remember: boolean;
}

export const DEFAULT_SETTINGS: ProviderSettings = {
  provider: 'offline',
  anthropicKey: '',
  anthropicModel: 'claude-opus-5-5',
  nvidiaKey: '',
  nvidiaModel: 'meta/llama-3.3-70b-instruct',
  nvidiaBaseUrl: '',
  openaiKey: '',
  openaiModel: 'gpt-4.1-mini',
  openaiBaseUrl: 'https://api.openai.com/v1',
  ollamaBaseUrl: 'http://127.0.0.1:11434/v1',
  ollamaModel: 'llama3.1',
  usdBridgeUrl: 'http://127.0.0.1:8765',
  remember: false,
};

const KEY = 'sahaiya-studio-settings';

export function loadSettings(): ProviderSettings {
  try {
    const raw = sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: ProviderSettings): void {
  const raw = JSON.stringify(s);
  sessionStorage.setItem(KEY, raw);
  if (s.remember) localStorage.setItem(KEY, raw);
  else localStorage.removeItem(KEY);
}

export function forgetKeys(): ProviderSettings {
  localStorage.removeItem(KEY);
  sessionStorage.removeItem(KEY);
  return { ...DEFAULT_SETTINGS };
}

/** NVIDIA's API refuses direct browser calls, so requests go through a proxy. */
export function nimBaseUrl(s: ProviderSettings): string {
  const custom = s.nvidiaBaseUrl.trim();
  if (custom && !(custom.startsWith('/proxy/') && !import.meta.env.DEV)) return custom;
  return import.meta.env.DEV ? '/proxy/nim/v1' : `${s.usdBridgeUrl.replace(/\/$/, '')}/nim/v1`;
}

export function hasKey(s: ProviderSettings): boolean {
  switch (s.provider) {
    case 'anthropic': return !!s.anthropicKey;
    case 'nvidia': return !!s.nvidiaKey;
    case 'openai': return !!s.openaiKey;
    default: return true;
  }
}
