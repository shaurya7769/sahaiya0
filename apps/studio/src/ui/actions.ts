import { useStudio } from '../store';
import type { ImportResult } from '../lib/importers';
import { saveProject } from '../lib/storage';

export function applyImportResult(r: ImportResult): void {
  const st = useStudio.getState();
  if (r.project) {
    st.setProject(r.project);
    void saveProject(r.project);
    st.toast('ok', `Opened ${r.project.name}.`);
  }
  if (r.policy) {
    st.setPolicy(r.policy);
    st.toast('ok', `Loaded a policy trained for ${r.policy.trainedSteps.toLocaleString()} steps.`);
  }
  const parts = [r.assets.length && `${r.assets.length} asset(s)`, r.media.length && `${r.media.length} media file(s)`].filter(Boolean);
  if (parts.length) st.toast('ok', `Imported ${parts.join(' and ')}.`);
  if (r.skipped.length) st.toast('info', `Skipped: ${r.skipped.slice(0, 5).join(', ')}${r.skipped.length > 5 ? '…' : ''}`);
}
