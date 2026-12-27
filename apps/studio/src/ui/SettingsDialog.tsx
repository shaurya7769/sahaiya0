import { useState } from 'react';
import { loadSettings, saveSettings, forgetKeys, type ProviderSettings, type ProviderId } from '../lib/settings';
import { bridgeHealth } from '../assets/bridge';
import { useStudio } from '../store';
import { Row, Select, Toggle } from './fields';

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [s, setS] = useState<ProviderSettings>(loadSettings());
  const [test, setTest] = useState('');
  const up = (p: Partial<ProviderSettings>) => setS((x) => ({ ...x, ...p }));
  const field = (k: keyof ProviderSettings, placeholder = '', secret = false) => (
    <input className="text" type={secret ? 'password' : 'text'} autoComplete="off" spellCheck={false} placeholder={placeholder} value={String(s[k] ?? '')} onChange={(e) => up({ [k]: e.target.value } as Partial<ProviderSettings>)} />
  );
  const save = () => {
    saveSettings(s);
    onClose();
  };
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Settings" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <h3>Model for prompts</h3>
        <Row label="Provider">
          <Select<ProviderId>
            value={s.provider}
            options={[
              { value: 'offline', label: 'Offline templates (no key)' },
              { value: 'anthropic', label: 'Anthropic Claude' },
              { value: 'nvidia', label: 'NVIDIA NIM (build.nvidia.com)' },
              { value: 'openai', label: 'OpenAI-compatible endpoint' },
              { value: 'ollama', label: 'Ollama on this PC' },
            ]}
            onChange={(v) => up({ provider: v })}
          />
        </Row>
        {s.provider === 'anthropic' && (
          <>
            <Row label="API key">{field('anthropicKey', 'sk-ant-…', true)}</Row>
            <Row label="Model">{field('anthropicModel', 'claude-opus-5-5')}</Row>
          </>
        )}
        {s.provider === 'nvidia' && (
          <>
            <Row label="API key">{field('nvidiaKey', 'nvapi-…', true)}</Row>
            <Row label="Model">{field('nvidiaModel')}</Row>
            <Row label="Base URL" hint="Leave empty: NVIDIA's API does not accept calls from web pages, so prompts go through the local helper (or the dev server).">{field('nvidiaBaseUrl', 'automatic (local helper)')}</Row>
            <p className="hint">NVIDIA NIM needs the local helper running (see below); it forwards your prompt with your key and nothing else.</p>
          </>
        )}
        {s.provider === 'openai' && (
          <>
            <Row label="API key">{field('openaiKey', 'sk-…', true)}</Row>
            <Row label="Model">{field('openaiModel')}</Row>
            <Row label="Base URL">{field('openaiBaseUrl')}</Row>
          </>
        )}
        {s.provider === 'ollama' && (
          <>
            <Row label="Base URL">{field('ollamaBaseUrl')}</Row>
            <Row label="Model">{field('ollamaModel')}</Row>
            <p className="hint">Start Ollama with OLLAMA_ORIGINS=* so the browser may call it.</p>
          </>
        )}
        <Row label="Remember on this device"><Toggle value={s.remember} onChange={(v) => up({ remember: v })} /></Row>
        <p className="hint">Keys stay in this browser (this tab only unless you tick Remember). They are sent only to the provider you pick and are never saved into projects or exports.</p>
        <div className="row-actions">
          <button
            onClick={async () => {
              setTest('Testing…');
              try {
                setTest(await (await import('../ai/providers')).testProvider(s));
              } catch (e) {
                setTest((e as Error).message === 'offline' ? 'Offline templates need no key.' : (e as Error).message);
              }
            }}
          >
            Test
          </button>
          <span className="hint">{test}</span>
        </div>

        <h3>OpenUSD bridge (full NVIDIA asset support)</h3>
        <Row label="Bridge URL">{field('usdBridgeUrl')}</Row>
        <pre className="code">{`pip install -r tools/usd-bridge/requirements.txt
python tools/usd-bridge/server.py`}</pre>
        <div className="row-actions">
          <button
            onClick={async () => {
              const ok = await bridgeHealth(s.usdBridgeUrl);
              useStudio.getState().setBridgeOnline(ok);
              setTest(ok ? 'USD bridge is running.' : 'USD bridge not reachable.');
            }}
          >
            Check bridge
          </button>
        </div>
        <div className="row-actions end">
          <button className="danger" onClick={() => { setS(forgetKeys()); setTest('Keys removed from this browser.'); }}>Forget keys</button>
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={save}>Save</button>
        </div>
      </div>
    </div>
  );
}
