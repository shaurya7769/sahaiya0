import { useEffect, useState, type ReactNode } from 'react';
import type { Vec3 } from '../types';

export function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="row" title={hint}>
      <span className="row-label">{label}</span>
      <span className="row-field">{children}</span>
    </label>
  );
}

export function Num({ value, onChange, step = 0.1, min, max, width }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; width?: number }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(+value.toFixed(4))), [value]);
  const commit = (t: string) => {
    const n = parseFloat(t);
    if (!Number.isFinite(n)) return setText(String(value));
    const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
    if (c !== value) onChange(c);
    setText(String(c));
  };
  return (
    <input
      className="num"
      style={width ? { width } : undefined}
      type="number"
      step={step}
      min={min}
      max={max}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
    />
  );
}

export function Vec({ value, onChange, step = 0.1 }: { value: Vec3; onChange: (v: Vec3) => void; step?: number }) {
  return (
    <span className="vec">
      {value.map((v, i) => (
        <Num key={i} value={v} step={step} onChange={(n) => onChange(value.map((x, j) => (j === i ? n : x)) as Vec3)} />
      ))}
    </span>
  );
}

export function Text({ value, onChange, placeholder, type = 'text' }: { value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);
  return (
    <input
      className="text"
      type={type}
      value={t}
      placeholder={placeholder}
      autoComplete="off"
      spellCheck={false}
      onChange={(e) => setT(e.target.value)}
      onBlur={() => t !== value && onChange(t)}
      onKeyDown={(e) => e.key === 'Enter' && t !== value && onChange(t)}
    />
  );
}

export function Color({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <input className="color" type="color" value={value} onChange={(e) => onChange(e.target.value)} />;
}

export function Select<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <select
      className="select"
      value={String(value)}
      onChange={(e) => {
        const o = options.find((x) => String(x.value) === e.target.value);
        if (o) onChange(o.value);
      }}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <span className="toggle">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      {label && <span>{label}</span>}
    </span>
  );
}

export function Slider({ value, min, max, step = 1, onChange }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  return (
    <span className="slider">
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
      <span className="slider-val">{+value.toFixed(2)}</span>
    </span>
  );
}

export function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="section">
      <header className="section-head">
        <h3>{title}</h3>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function Tabs<T extends string>({ value, tabs, onChange }: { value: T; tabs: { id: T; label: string }[]; onChange: (t: T) => void }) {
  return (
    <nav className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === value} className={t.id === value ? 'tab active' : 'tab'} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </nav>
  );
}
