// Client for the local OpenUSD bridge (tools/usd-bridge/server.py).

export async function bridgeHealth(base: string): Promise<boolean> {
  try {
    const r = await fetch(`${base}/health`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

async function asGlb(r: Response): Promise<Blob> {
  if (!r.ok) {
    let msg = `${r.status}`;
    try {
      msg = (await r.json()).error ?? msg;
    } catch { /* not json */ }
    throw new Error(msg);
  }
  return r.blob();
}

export async function convertWithBridge(base: string, url: string): Promise<Blob> {
  return asGlb(await fetch(`${base}/convert?url=${encodeURIComponent(url)}`));
}

export async function convertBlobWithBridge(base: string, blob: Blob, name: string): Promise<Blob> {
  return asGlb(await fetch(`${base}/convert?name=${encodeURIComponent(name)}`, { method: 'POST', body: blob }));
}

export async function bridgeInfo(base: string, url: string): Promise<Record<string, unknown>> {
  const r = await fetch(`${base}/info?url=${encodeURIComponent(url)}`);
  if (!r.ok) throw new Error(`bridge ${r.status}`);
  return r.json();
}
