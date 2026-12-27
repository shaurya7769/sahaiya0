import { useState } from 'react';
import { useStudio } from '../store';
import { importFiles, importUrl, placeAssets, IMPORT_ACCEPT } from '../lib/importers';
import { pickFiles, formatBytes } from '../lib/files';
import { deleteBlob } from '../lib/storage';
import { forgetAsset } from '../assets/loaders';
import type { MediaRecord } from '../types';
import { Section } from './fields';
import { applyImportResult } from './actions';

export function LibraryPanel() {
  const assets = useStudio((s) => s.project.assets);
  const media = useStudio((s) => s.project.media);
  const env = useStudio((s) => s.project.environment);
  const [url, setUrl] = useState('');
  const st = useStudio.getState;

  const doImport = async (dir = false) => {
    const files = await pickFiles(IMPORT_ACCEPT, true, dir);
    if (!files.length) return;
    st().setBusy('Importing…');
    try {
      applyImportResult(await importFiles(files, { place: true }));
    } catch (e) {
      st().toast('error', (e as Error).message);
    } finally {
      st().setBusy(null);
    }
  };

  const useMedia = (m: MediaRecord) => {
    if (m.type === 'hdri') st().setEnvironment({ environmentId: m.id, background: 'environment' });
    else if (m.type === 'image' || m.type === 'video') st().setEnvironment({ backgroundMediaId: m.id, background: 'media' });
  };

  return (
    <div className="panel-body">
      <Section title="Import">
        <div className="btn-grid">
          <button className="primary" onClick={() => doImport(false)}>Files…</button>
          <button onClick={() => doImport(true)}>Folder…</button>
        </div>
        <div className="robot-prompt">
          <input className="text" placeholder="https://…/model.glb or .usdz, .urdf, .hdr, .mp4" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button
            disabled={!url}
            onClick={async () => {
              try {
                const r = await importUrl(url);
                if ('format' in r) placeAssets([r]);
                setUrl('');
              } catch (e) {
                st().toast('error', (e as Error).message);
              }
            }}
          >
            Add
          </button>
        </div>
        <p className="hint">
          3D: GLB, glTF (+bin, textures), OBJ (+MTL), FBX, STL, PLY, Collada, USD/USDA/USDC/USDZ, URDF with its mesh folder, or a zip of any of these.
          Media: PNG, JPG, WebP, HDR, EXR, MP4, WebM, audio. Also studio projects, .sahaiya.zip bundles, World Packs and policy JSON. You can drop files on the viewport.
        </p>
      </Section>
      <Section title={`Assets (${assets.length})`}>
        <ul className="lib">
          {assets.map((a) => (
            <li key={a.id}>
              {a.thumbnail ? <img src={a.thumbnail} alt="" loading="lazy" /> : <span className="ico">◆</span>}
              <span className="name" title={a.url ?? a.name}>{a.name}<span className="hint"> {a.format.toUpperCase()} · {a.origin}{a.bytes ? ` · ${formatBytes(a.bytes)}` : ''}</span></span>
              <button className="mini" title="Place in scene" onClick={() => placeAssets([a])}>＋</button>
              <button
                className="mini danger"
                title="Remove from project"
                onClick={async () => {
                  st().removeAsset(a.id);
                  forgetAsset(a.id);
                  if (a.blobKey) await deleteBlob(a.blobKey);
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={`Media (${media.length})`}>
        <ul className="lib">
          {media.map((m) => (
            <li key={m.id}>
              <span className="ico">{m.type === 'hdri' ? '🌄' : m.type === 'video' ? '🎞' : m.type === 'audio' ? '♪' : '🖼'}</span>
              <span className="name">{m.name}<span className="hint"> {m.type}{m.bytes ? ` · ${formatBytes(m.bytes)}` : ''}{env.environmentId === m.id ? ' · lighting' : ''}{env.backgroundMediaId === m.id ? ' · background' : ''}</span></span>
              {m.type !== 'audio' && <button className="mini" title={m.type === 'hdri' ? 'Use as environment lighting' : 'Use as background'} onClick={() => useMedia(m)}>Use</button>}
              <button
                className="mini danger"
                title="Remove"
                onClick={async () => {
                  st().removeMedia(m.id);
                  if (m.blobKey) await deleteBlob(m.blobKey);
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <p className="hint">Images and videos can also texture a primitive (Inspector) or play on a media screen (Scene, Add).</p>
      </Section>
    </div>
  );
}
