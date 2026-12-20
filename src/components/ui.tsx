import { useEffect, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, X, Plus, Minus } from 'lucide-react';
import { useImg } from '../lib/images';

export function PageHeader({ title, sub, back, right }: { title: string; sub?: string; back?: boolean | string; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-2 no-print">
      {back && (
        <button onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))} className="p-2 -ml-2 rounded-full active:bg-slate-100">
          <ArrowLeft size={24} />
        </button>
      )}
      <div className="flex-1 min-w-0">
        <h1 className="text-xl font-bold truncate">{title}</h1>
        {sub && <p className="text-sm text-slate-500 truncate">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={`card ${onClick ? 'active:bg-slate-50 cursor-pointer' : ''} ${className}`}>
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ok' | 'wa' | 'danger' | 'ghost'; sm?: boolean; full?: boolean };
export function Btn({ variant = 'primary', sm, full, className = '', ...p }: BtnProps) {
  return <button type="button" {...p} className={`btn btn-${variant} ${sm ? 'btn-sm' : ''} ${full ? 'w-full' : ''} ${className}`} />;
}

const TONES: Record<string, string> = {
  gray: 'bg-slate-100 text-slate-700',
  green: 'bg-emerald-100 text-emerald-700',
  yellow: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-700',
  blue: 'bg-brand-100 text-brand-700',
};
export function Badge({ tone = 'gray', children }: { tone?: 'gray' | 'green' | 'yellow' | 'red' | 'blue'; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${TONES[tone]}`}>{children}</span>;
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 no-print" onClick={onClose}>
      <div className="bg-white w-full max-w-xl rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto p-4 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="p-2 rounded-full active:bg-slate-100">
            <X size={22} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="mb-3">
      <label className="label">{label}</label>
      {children}
      {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}

// Input teks yang menyimpan saat selesai mengetik (blur) -> hemat penulisan data
export function CommitInput({
  value, onCommit, multiline, className = '', ...rest
}: { value: string | number; onCommit: (v: string) => void; multiline?: boolean; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(String(value ?? ''));
  useEffect(() => setV(String(value ?? '')), [value]);
  const common = {
    value: v,
    onChange: (e: any) => setV(e.target.value),
    onBlur: () => {
      if (v !== String(value ?? '')) onCommit(v);
    },
    className: 'input ' + className,
  };
  return multiline ? <textarea rows={3} {...common} /> : <input {...rest} {...common} />;
}

export function Stepper({ value, onChange, max, disabled }: { value: number; onChange: (n: number) => void; max?: number; disabled?: boolean }) {
  const set = (n: number) => onChange(Math.max(0, max !== undefined ? Math.min(max, n) : n));
  return (
    <div className="flex items-center gap-1">
      <button type="button" disabled={disabled} onClick={() => set(value - 1)} className="w-11 h-11 rounded-xl bg-slate-200 active:bg-slate-300 flex items-center justify-center disabled:opacity-40">
        <Minus size={20} />
      </button>
      <input
        type="number" inputMode="numeric" disabled={disabled} value={value || 0}
        onChange={(e) => set(parseInt(e.target.value) || 0)} onFocus={(e) => e.target.select()}
        className="w-16 h-11 text-center text-lg font-bold border border-slate-300 rounded-xl disabled:bg-slate-100"
      />
      <button type="button" disabled={disabled} onClick={() => set(value + 1)} className="w-11 h-11 rounded-xl bg-brand-600 text-white active:bg-brand-700 flex items-center justify-center disabled:opacity-40">
        <Plus size={20} />
      </button>
    </div>
  );
}

// Kotak isi jumlah per ukuran
export function SizeGrid({ sizes, onChange, limits }: { sizes: Record<string, number>; onChange: (s: Record<string, number>) => void; limits?: Record<string, number> }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {Object.keys(sizes).map((k) => {
        const max = limits ? Math.max(0, limits[k] ?? 0) : undefined;
        const habis = max === 0;
        return (
          <label key={k} className={`bg-slate-50 border border-slate-200 rounded-xl p-2 text-center block ${habis ? 'opacity-50' : ''}`}>
            <div className="text-sm font-bold text-slate-600">
              {k}{max !== undefined && <span className="font-normal text-xs"> (sisa {max})</span>}
            </div>
            <input
              type="number" inputMode="numeric" value={sizes[k] || ''} placeholder="0" disabled={habis}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                let n = Math.max(0, parseInt(e.target.value) || 0);
                if (max !== undefined) n = Math.min(n, max);
                onChange({ ...sizes, [k]: n });
              }}
              className="w-full text-center text-xl font-bold bg-transparent focus:outline-none"
            />
          </label>
        );
      })}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: { key: string; label: string }[]; value: string; onChange: (k: string) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto px-4 py-3 bg-white border-b border-slate-200 no-print">
      {tabs.map((t) => (
        <button key={t.key} onClick={() => onChange(t.key)} className={`chip ${value === t.key ? 'chip-on' : ''}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="text-center text-slate-500 py-10 px-4">{text}</div>;
}

export function Bar({ pct, tone = 'blue' }: { pct: number; tone?: 'blue' | 'green' | 'red' | 'yellow' }) {
  const color = { blue: 'bg-brand-600', green: 'bg-emerald-500', red: 'bg-red-500', yellow: 'bg-amber-500' }[tone];
  return (
    <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
      <div className={`h-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}

export function Img({ id, className = '', onClick }: { id: string; className?: string; onClick?: () => void }) {
  const src = useImg(id);
  if (!src) return <div className={`bg-slate-100 flex items-center justify-center text-xs text-slate-400 ${className}`}>memuat...</div>;
  return <img src={src} onClick={onClick} className={className} alt="" />;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between mt-5 mb-2 px-1">
      <h3 className="font-bold text-slate-700">{children}</h3>
      {right}
    </div>
  );
}

export const confirmDel = (msg: string) => window.confirm(msg);
