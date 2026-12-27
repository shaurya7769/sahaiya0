import { create } from 'zustand';
import type {
  AssetRecord, Entity, EnvironmentSettings, MediaRecord, PolicyWeights, Project, PromptRecord, RlConfig, TrainingPoint,
} from './types';
import { newId, nowIso, starterProject } from './lib/defaults';

export type Mode = 'edit' | 'play' | 'policy';
export type GizmoMode = 'translate' | 'rotate' | 'scale';

export interface Toast {
  id: string;
  kind: 'info' | 'ok' | 'error';
  text: string;
}

interface StudioState {
  project: Project;
  selectedId: string | null;
  mode: Mode;
  gizmo: GizmoMode;
  past: Entity[][];
  future: Entity[][];
  toasts: Toast[];
  busy: string | null;
  training: boolean;
  bridgeOnline: boolean;
  /** Bumped whenever an asset or media file finishes loading, so views refresh. */
  revision: number;

  setProject(p: Project): void;
  renameProject(name: string): void;
  select(id: string | null): void;
  setMode(m: Mode): void;
  setGizmo(g: GizmoMode): void;
  addEntities(list: Entity[], select?: boolean): void;
  replaceEntities(list: Entity[]): void;
  updateEntity(id: string, patch: (e: Entity) => Entity, history?: boolean): void;
  removeEntity(id: string): void;
  duplicateEntity(id: string): void;
  commit(): void;
  undo(): void;
  redo(): void;
  setEnvironment(patch: Partial<EnvironmentSettings>): void;
  addAsset(a: AssetRecord): void;
  updateAsset(id: string, patch: Partial<AssetRecord>): void;
  removeAsset(id: string): void;
  addMedia(m: MediaRecord): void;
  removeMedia(id: string): void;
  setRl(patch: (rl: RlConfig) => RlConfig): void;
  setTrainingPoints(points: TrainingPoint[]): void;
  setTrainingRunning(v: boolean): void;
  setPolicy(p: PolicyWeights | undefined): void;
  addPrompt(p: PromptRecord): void;
  toast(kind: Toast['kind'], text: string): void;
  dismiss(id: string): void;
  setBusy(text: string | null): void;
  setBridgeOnline(v: boolean): void;
  bump(): void;
}

const touch = (p: Project): Project => ({ ...p, updatedAt: nowIso() });
const HISTORY_LIMIT = 80;

export const useStudio = create<StudioState>((set, get) => ({
  project: starterProject(),
  selectedId: null,
  mode: 'edit',
  gizmo: 'translate',
  past: [],
  future: [],
  toasts: [],
  busy: null,
  training: false,
  bridgeOnline: false,
  revision: 0,

  setProject: (p) => set({ project: p, selectedId: null, past: [], future: [], mode: 'edit' }),
  renameProject: (name) => set((s) => ({ project: touch({ ...s.project, name }) })),
  select: (id) => set({ selectedId: id }),
  setMode: (mode) => set({ mode }),
  setGizmo: (gizmo) => set({ gizmo }),

  commit: () => set((s) => ({ past: [...s.past.slice(-HISTORY_LIMIT), s.project.entities], future: [] })),

  addEntities: (list, select = true) => {
    get().commit();
    set((s) => ({
      project: touch({ ...s.project, entities: [...s.project.entities, ...list] }),
      selectedId: select && list.length ? list[list.length - 1].id : s.selectedId,
    }));
  },

  replaceEntities: (list) => {
    get().commit();
    set((s) => ({ project: touch({ ...s.project, entities: list }), selectedId: null }));
  },

  updateEntity: (id, patch, history = true) => {
    if (history) get().commit();
    set((s) => ({
      project: touch({ ...s.project, entities: s.project.entities.map((e) => (e.id === id ? patch(e) : e)) }),
    }));
  },

  removeEntity: (id) => {
    get().commit();
    set((s) => ({
      project: touch({ ...s.project, entities: s.project.entities.filter((e) => e.id !== id) }),
      selectedId: s.selectedId === id ? null : s.selectedId,
    }));
  },

  duplicateEntity: (id) => {
    const src = get().project.entities.find((e) => e.id === id);
    if (!src) return;
    const copy = structuredClone(src) as Entity;
    copy.id = newId(src.kind);
    copy.name = `${src.name} copy`;
    copy.transform.position = [src.transform.position[0] + 0.5, src.transform.position[1], src.transform.position[2] + 0.5];
    get().addEntities([copy]);
  },

  undo: () => set((s) => {
    if (!s.past.length) return s;
    const prev = s.past[s.past.length - 1];
    return { past: s.past.slice(0, -1), future: [s.project.entities, ...s.future], project: touch({ ...s.project, entities: prev }) };
  }),

  redo: () => set((s) => {
    if (!s.future.length) return s;
    const [next, ...rest] = s.future;
    return { future: rest, past: [...s.past, s.project.entities], project: touch({ ...s.project, entities: next }) };
  }),

  setEnvironment: (patch) => set((s) => ({ project: touch({ ...s.project, environment: { ...s.project.environment, ...patch } }) })),
  addAsset: (a) => set((s) => ({ project: touch({ ...s.project, assets: [...s.project.assets.filter((x) => x.id !== a.id), a] }) })),
  updateAsset: (id, patch) => set((s) => ({
    project: touch({ ...s.project, assets: s.project.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) }),
  })),
  removeAsset: (id) => set((s) => ({
    project: touch({
      ...s.project,
      assets: s.project.assets.filter((a) => a.id !== id),
      entities: s.project.entities.filter((e) => !(e.kind === 'asset' && e.assetId === id)),
    }),
  })),
  addMedia: (m) => set((s) => ({ project: touch({ ...s.project, media: [...s.project.media.filter((x) => x.id !== m.id), m] }) })),
  removeMedia: (id) => set((s) => ({ project: touch({ ...s.project, media: s.project.media.filter((m) => m.id !== id) }) })),
  setRl: (patch) => set((s) => ({ project: touch({ ...s.project, rl: patch(s.project.rl) }) })),
  setTrainingPoints: (training) => set((s) => ({ project: { ...s.project, training } })),
  setTrainingRunning: (training) => set({ training }),
  setPolicy: (policy) => set((s) => ({ project: touch({ ...s.project, policy }) })),
  addPrompt: (p) => set((s) => ({ project: touch({ ...s.project, prompts: [...s.project.prompts, p].slice(-200) }) })),

  toast: (kind, text) => {
    const id = newId('t');
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, kind, text }] }));
    setTimeout(() => get().dismiss(id), kind === 'error' ? 9000 : 4500);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setBusy: (busy) => set({ busy }),
  setBridgeOnline: (bridgeOnline) => set({ bridgeOnline }),
  bump: () => set((s) => ({ revision: s.revision + 1 })),
}));

export const selectedEntity = (s: StudioState): Entity | undefined =>
  s.project.entities.find((e) => e.id === s.selectedId);
