import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './styles.css';

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const root = createRoot(document.getElementById('root')!);
if (webglAvailable()) root.render(<App />);
else
  root.render(
    <div className="no-webgl">
      <h1>SAHAIYA Sim Studio</h1>
      <p>This browser has 3D graphics (WebGL) turned off or unsupported. Please use a recent Chrome, Edge or Firefox with hardware acceleration on.</p>
    </div>,
  );

// Installable app with offline support (production builds only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`));
}
