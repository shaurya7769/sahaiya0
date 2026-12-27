import { useEffect, useState } from 'react';
import { useStudio } from '../store';
import { NVIDIA_ROOTS, NVIDIA_FEATURED, listNvidia, nvUrl, nvThumb, LOADABLE, type NvEntry } from '../assets/nvidia';
import { formatOf } from '../assets/loaders';
import { mediaTypeOf } from '../assets/media';
import { newId, nowIso } from '../lib/defaults';
import { formatBytes } from '../lib/files';
import { placeAssets } from '../lib/importers';
import type { AssetRecord, MediaRecord } from '../types';
import { Section } from './fields';

function addNvidia(key: string, name: string): void {
  const st = useStudio.getState();
  const url = nvUrl(key);
  const mt = mediaTypeOf(key);
  if (mt === 'hdri') {
    let m = st.project.media.find((x) => x.url === url);
    if (!m) {
      m = { id: newId('media'), name, type: 'hdri', mime: 'image/vnd.radiance', url, addedAt: nowIso() } satisfies MediaRecord;
      st.addMedia(m);
    }
    st.setEnvironment({ environmentId: m.id, background: 'environment' });
    st.toast('ok', `${name} now lights the scene.`);
    return;
  }
  const format = formatOf(key);
  if (!format) return st.toast('error', 'That file type cannot be placed.');
  let rec = st.project.assets.find((a) => a.url === url);
  if (!rec) {
    rec = { id: newId('nv'), name, format, origin: 'nvidia', url, thumbnail: nvThumb(key), license: 'NVIDIA Omniverse content license', addedAt: nowIso() } satisfies AssetRecord;
    st.addAsset(rec);
  }
  if ((format === 'usd' || format === 'usdc' || format === 'usda') && !st.bridgeOnline) {
    st.toast('info', 'Loading NVIDIA USD in the browser. Most Isaac assets need the USD bridge (Settings explains how to start it).');
  }
  placeAssets([rec]);
}

export function NvidiaPanel() {
  const [path, setPath] = useState<string | null>(null);
  const [entries, setEntries] = useState<NvEntry[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('');
  const bridge = useStudio((s) => s.bridgeOnline);

  useEffect(() => {
    if (!path) return;
    let live = true;
    setLoading(true);
    setError('');
    listNvidia(path)
      .then((e) => live && setEntries(e))
      .catch((e: Error) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [path]);

  const crumbs = path ? path.replace(/\/$/, '').split('/') : [];
  const shown = entries.filter((e) => (e.kind === 'folder' || LOADABLE.test(e.name)) && e.name.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="panel-body">
      <p className={bridge ? 'status ok' : 'status warn'}>
        {bridge ? 'USD bridge connected: NVIDIA USD loads fully.' : 'USD bridge offline: URDF, HDRI and simple USD load in the browser; start the bridge for full Isaac assets.'}
      </p>
      {!path && (
        <>
          <Section title="Featured">
            <div className="cards">
              {NVIDIA_FEATURED.map((f) => (
                <button key={f.key} className="card" onClick={() => addNvidia(f.key, f.name)} title={f.key}>
                  <img src={nvThumb(f.key)} alt="" loading="lazy" onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')} />
                  <span className="card-name">{f.name}</span>
                  <span className="card-note">{f.category} · {f.note}</span>
                </button>
              ))}
            </div>
          </Section>
          <Section title="Browse the NVIDIA library">
            <ul className="roots">
              {NVIDIA_ROOTS.map((r) => (
                <li key={r.prefix} onClick={() => setPath(r.prefix)}>
                  <b>{r.label}</b>
                  <span className="hint">{r.note}</span>
                </li>
              ))}
            </ul>
            <p className="hint">Content from NVIDIA's public Omniverse/Isaac Sim asset bucket, streamed on demand and not copied into the project. NVIDIA's content license applies.</p>
          </Section>
        </>
      )}
      {path && (
        <>
          <div className="crumbs">
            <button className="link" onClick={() => setPath(null)}>NVIDIA</button>
            {crumbs.slice(2).map((c, i) => (
              <span key={i}>
                {' / '}
                <button className="link" onClick={() => setPath(crumbs.slice(0, i + 3).join('/') + '/')}>{c}</button>
              </span>
            ))}
          </div>
          <input className="text" placeholder="Filter this folder" value={filter} onChange={(e) => setFilter(e.target.value)} />
          {loading && <p className="hint">Loading…</p>}
          {error && <p className="error">{error}</p>}
          <div className="cards">
            {shown.map((e) =>
              e.kind === 'folder' ? (
                <button key={e.key} className="card folder" onClick={() => { setFilter(''); setPath(e.key); }}>
                  <span className="folder-ico">📁</span>
                  <span className="card-name">{e.name}</span>
                </button>
              ) : (
                <button key={e.key} className="card" onClick={() => addNvidia(e.key, e.name.replace(/\.[^.]+$/, ''))} title={`Add ${e.name}`}>
                  {e.thumb ? <img src={e.thumb} alt="" loading="lazy" /> : <span className="folder-ico">{mediaTypeOf(e.name) ? '🌄' : '◆'}</span>}
                  <span className="card-name">{e.name}</span>
                  <span className="card-note">{formatBytes(e.size)}</span>
                </button>
              ),
            )}
          </div>
          {!loading && !error && shown.length === 0 && <p className="hint">Nothing loadable here.</p>}
        </>
      )}
    </div>
  );
}
