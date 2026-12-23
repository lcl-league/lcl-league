import { useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff, Loader2, ArrowLeft, Check, X } from 'lucide-react';
import Stadium from '../components/Stadium';
import { LOGO } from '../components/ui';
import { api, COUNTRIES, normMobile, okEmail, pwCheck, REM } from '../lib/supabase';
import { useAuth } from '../lib/auth';

type View = 'login' | 'register' | 'forgot' | 'sent' | 'confirm' | 'reset' | 'helped';

function PwField({ name, label, value, onChange, auto = 'current-password' }: { name: string; label: string; value: string; onChange: (v: string) => void; auto?: string }) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      <span className="label">{label}</span>
      <span className="relative block">
        <input className="input pr-12" name={name} type={show ? 'text' : 'password'} autoComplete={auto} value={value} onChange={e => onChange(e.target.value)} required />
        <button type="button" onClick={() => setShow(s => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 grid h-9 w-9 place-items-center rounded-lg text-mute hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      </span>
    </label>
  );
}
function Meter({ p, mobile }: { p: string; mobile: string }) {
  if (!p) return null;
  const c = pwCheck(p, mobile);
  const L: [keyof typeof c.r, string][] = [['len', '8+ characters'], ['up', 'Uppercase'], ['low', 'Lowercase'], ['num', 'Number'], ['sym', 'Symbol']];
  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex gap-1">{[0, 1, 2, 3, 4, 5].map(i => <span key={i} className={`h-1 flex-1 rounded-full ${i < c.score ? (c.score >= 5 ? 'bg-pitch' : c.score >= 3 ? 'bg-gold' : 'bg-red') : 'bg-line'}`} />)}</div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px]">{L.map(([k, l]) => <span key={k} className={`flex items-center gap-1 ${c.r[k] ? 'text-pitch' : 'text-mute'}`}>{c.r[k] ? <Check size={11} /> : <X size={11} />}{l}</span>)}</div>
      {c.bad && <div className="text-[12px] text-red">{c.bad}</div>}
    </div>
  );
}

export default function Login() {
  const { recovery, clearRecovery, refresh } = useAuth();
  const [view, setView] = useState<View>(recovery ? 'reset' : 'login');
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [msg, setMsg] = useState('');
  const [cc, setCc] = useState('+971'), [id, setId] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState('');
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [remember, setRemember] = useState(REM.on());
  const go = (v: View, m = '') => { setView(v); setErr(''); setMsg(m); setPw(''); setPw2(''); };
  const isMail = id.includes('@');

  async function run(fn: () => Promise<void>) { setErr(''); setBusy(true); try { await fn(); } catch (e: any) { setErr(e.message || 'Something went wrong.'); } finally { setBusy(false); } }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (view === 'login') return run(async () => {
      if (!id.trim()) throw new Error('Enter your mobile number or email.');
      if (!pw) throw new Error('Enter your password.');
      REM.set(remember); await api.login(id.trim(), pw, cc); await refresh();
    });
    if (view === 'register') return run(async () => {
      const m = normMobile(cc, id);
      if (name.trim().length < 2) throw new Error('Please enter your full name.');
      if (!m) throw new Error('Please enter a valid mobile number (pick the right country).');
      if (email && !okEmail(email)) throw new Error('That email doesn’t look right — fix it, or leave it empty.');
      const c = pwCheck(pw, m); if (!c.ok) throw new Error(c.bad || 'Password needs 8+ characters with uppercase, lowercase, a number and a symbol.');
      if (pw !== pw2) throw new Error('The two passwords don’t match.');
      const r = await api.register({ full_name: name.trim(), mobile: m, email: email.trim().toLowerCase(), password: pw });
      if (r.confirm && email) { go('confirm', email); return; }
      if (r.confirm) { try { await api.login(m, pw, cc); await refresh(); } catch { go('login', 'Account created. Sign in with your mobile number and password.'); } }
      else await refresh();
    });
    if (view === 'forgot') return run(async () => {
      if (!id.trim()) throw new Error('Enter your mobile number or email.');
      let v = id.trim();
      if (isMail) { if (!okEmail(v)) throw new Error('That email doesn’t look right.'); v = v.toLowerCase(); }
      else { const m = normMobile(cc, v); if (!m) throw new Error('Please enter a valid mobile number (pick the right country).'); v = m; }
      const r = await api.forgotAny(v);
      if (r.kind === 'none') throw new Error(isMail ? 'No LCL account uses that email. Try your mobile number instead.' : 'No LCL account uses that mobile number. Check the country code, or create an account.');
      if (r.kind === 'email') go('sent', r.to || ''); else go('helped');
    });
    if (view === 'reset') return run(async () => {
      const c = pwCheck(pw); if (!c.ok) throw new Error(c.bad || 'Password needs 8+ characters with uppercase, lowercase, a number and a symbol.');
      if (pw !== pw2) throw new Error('The two passwords don’t match.');
      await api.setPassword(pw); clearRecovery(); history.replaceState(null, '', location.pathname + '#/'); await refresh();
    });
  };

  const title: Record<View, [string, string]> = {
    login: ['Welcome back, legend', 'Sign in to enter the Legendary Cricket League'],
    register: ['Join the league', 'Create your free LCL account'],
    forgot: ['Forgot password', 'Enter the mobile number or email you sign in with'],
    helped: ['Help is on the way', ''],
    sent: ['Check your inbox', ''], confirm: ['Almost there', ''],
    reset: ['New password', 'Choose a strong password you don’t use elsewhere']
  };
  const tabs = (view === 'login' || view === 'register') && (
    <div className="relative mb-5 grid grid-cols-2 rounded-xl bg-white/5 p-1 border border-white/10" role="tablist">
      <span className={`absolute inset-y-1 w-[calc(50%-4px)] rounded-lg bg-gold transition-transform duration-300 ${view === 'register' ? 'translate-x-[calc(100%+4px)]' : 'translate-x-0'} left-1`} />
      {(['login', 'register'] as View[]).map(v => <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => go(v)} className={`relative h-9 text-[13.5px] font-semibold transition ${view === v ? 'text-[#1a1203]' : 'text-white/70'}`}>{v === 'login' ? 'Sign in' : 'Create account'}</button>)}
    </div>
  );
  const ccSelect = <select aria-label="Country code" className="input w-[104px] shrink-0 px-2" value={cc} onChange={e => setCc(e.target.value)}>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{c} {n}</option>)}</select>;

  let body: ReactNode = null;
  if (view === 'login') body = (
    <>
      <label className="block"><span className="label">Mobile number or email</span>
        <span className="flex gap-2">{!isMail && ccSelect}<input className="input" inputMode={isMail ? 'email' : 'tel'} autoComplete="username" placeholder="50 123 4567 or you@email.com" value={id} onChange={e => setId(e.target.value)} required /></span>
      </label>
      <PwField name="password" label="Password" value={pw} onChange={setPw} />
      <div className="flex items-center justify-between text-[13px]">
        <label className="flex items-center gap-2 text-sub cursor-pointer"><input type="checkbox" className="h-4 w-4 accent-[#f5b942]" checked={remember} onChange={e => setRemember(e.target.checked)} />Remember me</label>
        <button type="button" className="font-semibold text-gold hover:underline" onClick={() => go('forgot')}>Forgot password?</button>
      </div>
    </>
  );
  if (view === 'register') body = (
    <>
      <label className="block"><span className="label">Full name</span><input className="input" autoComplete="name" placeholder="As known in LCL" value={name} onChange={e => setName(e.target.value)} required /></label>
      <label className="block"><span className="label">Mobile number</span><span className="flex gap-2">{ccSelect}<input className="input" inputMode="tel" autoComplete="tel-national" value={id} onChange={e => setId(e.target.value)} required /></span></label>
      <label className="block"><span className="label">Email <span className="text-mute font-normal">(optional, for password resets)</span></span><input className="input" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <div><PwField name="password" label="Password" value={pw} onChange={setPw} auto="new-password" /><Meter p={pw} mobile={normMobile(cc, id) || ''} /></div>
      <PwField name="confirm" label="Confirm password" value={pw2} onChange={setPw2} auto="new-password" />
    </>
  );
  if (view === 'forgot') body = <>
    <label className="block"><span className="label">Mobile number or email</span>
      <span className="flex gap-2">{!isMail && ccSelect}<input className="input" inputMode={isMail ? 'email' : 'tel'} autoComplete="username" placeholder="50 123 4567 or you@email.com" value={id} onChange={e => setId(e.target.value)} required /></span>
    </label>
    <p className="text-[12.5px] text-white/60">If your account has an email, we email you a link to set a new password. If it has no email, the LCL admins get a message and send you a temporary password on WhatsApp.</p>
  </>;
  if (view === 'reset') body = <><div><PwField name="password" label="New password" value={pw} onChange={setPw} auto="new-password" /><Meter p={pw} mobile="" /></div><PwField name="confirm" label="Confirm new password" value={pw2} onChange={setPw2} auto="new-password" /></>;

  return (
    <div className="dark relative min-h-[100dvh] overflow-hidden bg-[#071426] text-white">
      <Stadium />
      <div className="absolute inset-0 bg-gradient-to-t from-[#071426] via-[#071426]/55 to-[#071426]/20" />
      <div className="relative mx-auto flex min-h-[100dvh] max-w-6xl flex-col items-center justify-center gap-10 px-4 py-10 lg:flex-row lg:justify-between">
        <div className="hidden max-w-md lg:block page-enter">
          <img src={LOGO} alt="" className="h-20 w-20 rounded-2xl ring-2 ring-gold/50 shadow-glow" />
          <div className="eyebrow mt-6">Since 2020 · Season 9</div>
          <h1 className="mt-2 font-disp text-6xl font-extrabold uppercase leading-[.95] tracking-wide">Legendary<br /><span className="text-gold">Cricket</span> League</h1>
          <p className="mt-4 text-[15px] text-white/70">Scores, scorecards, players, teams, tournaments, rankings and records — every LCL match since 2020, in one place.</p>
        </div>
        <div className="glass w-full max-w-[430px] rounded-3xl !bg-[#0b1630]/70 p-6 sm:p-8 shadow-glass page-enter" style={{ animationDelay: '.08s' }}>
          <div className="mb-6 flex items-center gap-3">
            <img src={LOGO} alt="LCL" className="h-12 w-12 rounded-xl ring-1 ring-gold/40 lg:hidden" />
            <div><h2 className="font-disp text-[28px] font-bold uppercase tracking-wide leading-none">{title[view][0]}</h2>{title[view][1] && <p className="mt-1 text-[13.5px] text-white/65">{title[view][1]}</p>}</div>
          </div>
          {tabs}
          {msg && view !== 'confirm' && view !== 'sent' && <div className="mb-4 rounded-xl border border-pitch/40 bg-pitch/10 px-3 py-2.5 text-[13px] text-[#9ff3d6]">{msg}</div>}
          {view === 'helped' && <div className="space-y-4"><div className="rounded-xl border border-gold/40 bg-gold/10 p-3 text-[13.5px] leading-relaxed">Your account has no email, so we’ve told the <b>LCL admins</b>. They’ll send you a <b>temporary password on WhatsApp</b> soon.<br /><br />After you sign in, add your email on the <b>Profile</b> page — next time you can reset your password yourself.</div><button className="btn-gold w-full" onClick={() => go('login')}>Back to sign in</button></div>}
          {view === 'sent' && <div className="space-y-4"><div className="rounded-xl border border-pitch/40 bg-pitch/10 p-3 text-[13.5px]">We sent a link to set a new password to <b>{msg || 'your email'}</b>. Open it on this phone within 1 hour. Check your spam folder if it isn’t there in a few minutes.</div><button className="btn-ghost w-full" onClick={() => go('login')}>Back to sign in</button></div>}
          {view === 'confirm' && <div className="space-y-4"><div className="rounded-xl border border-pitch/40 bg-pitch/10 p-3 text-[13.5px]">We sent a confirmation link to <b>{msg}</b>. Open it to activate your account, then sign in with your mobile number.</div><button className="btn-gold w-full" onClick={() => go('login')}>Go to sign in</button></div>}
          {body && <form onSubmit={submit} noValidate className="space-y-4">
            {err && <p role="alert" className="rounded-xl border border-red/40 bg-red/10 px-3 py-2.5 text-[13px] text-[#fecaca]">{err}</p>}
            {body}
            <button className="btn-gold w-full h-12 text-[15px]" disabled={busy}>{busy && <Loader2 size={18} className="animate-spin" />}{{ login: 'Sign in', register: 'Create account', forgot: 'Reset my password', reset: 'Save new password' }[view as 'login']}</button>
          </form>}
          {(view === 'forgot') && <button className="mt-4 inline-flex items-center gap-1 text-[13px] text-white/70 hover:text-white" onClick={() => go('login')}><ArrowLeft size={14} />Back to sign in</button>}
          <p className="mt-6 text-center text-[11.5px] text-white/45">Uses your existing LCL account — the same sign-in as the LCL games page.</p>
        </div>
      </div>
    </div>
  );
}
