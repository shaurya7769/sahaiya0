import { useStudio } from '../store';
import { Row, Num, Color, Select, Toggle, Slider, Section } from './fields';
import type { EnvironmentSettings } from '../types';

export function WorldPanel() {
  const env = useStudio((s) => s.project.environment);
  const media = useStudio((s) => s.project.media);
  const set = (p: Partial<EnvironmentSettings>) => useStudio.getState().setEnvironment(p);
  const hdris = media.filter((m) => m.type === 'hdri');
  const backs = media.filter((m) => m.type === 'image' || m.type === 'video' || m.type === 'hdri');
  return (
    <div className="panel-body">
      <Section title="Environment">
        <Row label="Lighting (HDRI)">
          <Select value={env.environmentId ?? ''} options={[{ value: '', label: 'None (lights only)' }, ...hdris.map((m) => ({ value: m.id, label: m.name }))]} onChange={(v) => set({ environmentId: v || undefined })} />
        </Row>
        <Row label="HDRI strength"><Slider min={0} max={3} step={0.05} value={env.environmentIntensity} onChange={(v) => set({ environmentIntensity: v })} /></Row>
        <Row label="Background">
          <Select<EnvironmentSettings['background']> value={env.background} options={[{ value: 'color', label: 'Colour' }, { value: 'environment', label: 'HDRI' }, { value: 'media', label: 'Image or video' }]} onChange={(v) => set({ background: v })} />
        </Row>
        {env.background === 'color' && <Row label="Colour"><Color value={env.backgroundColor} onChange={(v) => set({ backgroundColor: v })} /></Row>}
        {env.background === 'media' && (
          <Row label="Media"><Select value={env.backgroundMediaId ?? ''} options={[{ value: '', label: 'Choose…' }, ...backs.map((m) => ({ value: m.id, label: m.name }))]} onChange={(v) => set({ backgroundMediaId: v || undefined })} /></Row>
        )}
        <Row label="Fog"><Slider min={0} max={0.15} step={0.005} value={env.fogDensity} onChange={(v) => set({ fogDensity: v })} /></Row>
        <p className="hint">Get HDRIs from the NVIDIA tab (Skies) or import your own .hdr / .exr, photos and videos in the Library tab.</p>
      </Section>
      <Section title="Ground and physics">
        <Row label="Ground size (m)"><Num value={env.groundSize} min={2} max={400} step={1} onChange={(v) => set({ groundSize: v })} /></Row>
        <Row label="Ground colour"><Color value={env.groundColor} onChange={(v) => set({ groundColor: v })} /></Row>
        <Row label="Grid"><Toggle value={env.showGrid} onChange={(v) => set({ showGrid: v })} /></Row>
        <Row label="Gravity (m/s²)"><Num value={env.gravity} step={0.1} onChange={(v) => set({ gravity: v })} /></Row>
      </Section>
    </div>
  );
}
