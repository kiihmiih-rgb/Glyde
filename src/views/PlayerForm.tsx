import { useRef, useState } from 'react';
import { api, ApiError, type Passage } from '../api.ts';
import { TIME_LIMIT_MS } from '../../shared/engine.ts';
import { sfx } from '../sound.ts';

type FieldName = 'name' | 'phone' | 'email' | 'consent';
export type Started = { passage: Passage; ticket: string; name: string };
const num = new Intl.NumberFormat();

// Before the run: who's playing. The server checks one-try-per-person here, so nobody types for nothing.
export default function PlayerForm({ onStart }: { onStart: (s: Started) => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [errField, setErrField] = useState<FieldName | null>(null);
  const [dupe, setDupe] = useState<{ rank: number; score: number } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const reset = () => { setName(''); setPhone(''); setEmail(''); setConsent(false); setErr(''); setErrField(null); setDupe(null); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(''); setErrField(null); setSending(true); sfx.transmit();
    try {
      const r = await api.start({ name, phone, email, consent });
      onStart({ ...r, name: name.trim().replace(/\s+/g, ' ') });
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && typeof e.data.rank === 'number') setDupe({ rank: e.data.rank, score: Number(e.data.score) });
      else {
        const f = e instanceof ApiError ? (e.data.field as FieldName | undefined) ?? null : null;
        setErr((e as Error).message); setErrField(f);
        if (f) requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>(`[name="${f}"]`)?.focus());
      }
    } finally { setSending(false); }
  };

  if (dupe) return (
    <div className="screen mx-auto max-w-2xl p-10 text-center" aria-live="polite">
      <h3 className="condensed text-5xl font-bold text-alert">You’ve Already Played Before</h3>
      <p className="mt-4 text-lg text-ink-2">That phone number or email is already on the board, and it’s one try per person. Your saved score is <b className="text-ink">{num.format(dupe.score)}</b>, ranked <b className="text-signal">#{num.format(dupe.rank)}</b>.</p>
      <button onClick={reset} autoFocus className="keycap-gold mt-8 w-full py-4 font-mono text-base font-bold uppercase tracking-[0.2em]">Next Player →</button>
    </div>
  );

  return (
    <form ref={formRef} onSubmit={submit} className="screen mx-auto flex max-w-3xl flex-col gap-5 p-10">
      <div>
        <h3 className="condensed text-4xl font-bold">Who’s Playing?</h3>
        <p className="mt-1 text-ink-2">Enter your details, then type as fast as you can for <b className="text-signal">{TIME_LIMIT_MS / 1000} seconds</b>. One try per person.</p>
      </div>
      <Field label="Name" name="name" placeholder="e.g. Priya Sharma…" value={name} onChange={setName} autoComplete="name" required maxLength={40} autoFocus error={errField === 'name' ? err : ''} />
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Phone" name="phone" placeholder="+91 98765 43210…" type="tel" value={phone} onChange={setPhone} autoComplete="tel" required inputMode="tel" error={errField === 'phone' ? err : ''} />
        <Field label="Email" name="email" placeholder="you@example.com…" type="email" value={email} onChange={setEmail} autoComplete="email" required spellCheck={false} autoCapitalize="off" error={errField === 'email' ? err : ''} />
      </div>
      <label className="flex items-start gap-3 text-sm text-ink-2">
        <input type="checkbox" name="consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#E6B54A]" required />
        Kreo may contact me about this contest. Only my name appears on the leaderboard.
      </label>
      {err && (!errField || errField === 'consent') && <div className="rounded-lg border border-alert/50 bg-alert/10 px-4 py-2 font-mono text-xs text-alert" role="alert">{err}</div>}
      <button disabled={sending} aria-busy={sending} className="keycap-gold py-5 font-mono text-lg font-bold uppercase tracking-[0.2em]">
        {sending ? 'Checking…' : 'Ready → Start'}
      </button>
    </form>
  );
}

function Field({ label, onChange, error, ...rest }: { label: string; onChange: (v: string) => void; error?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'>) {
  const errId = `${rest.name}-error`;
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input {...rest} aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined} onChange={(e) => onChange(e.target.value)}
        className={`field mt-1.5 block w-full px-4 py-3 font-mono text-lg tracking-wide placeholder:text-ink/25 ${error ? 'outline outline-2 outline-alert' : ''}`} />
      {error && <span id={errId} role="alert" className="mt-1.5 block font-mono text-xs text-alert">{error}</span>}
    </label>
  );
}
