import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { admin } from '../lib/games';

// A STUMPS PDF shared to the installed LCL app (Android "Share" menu) waits here for one tap to upload.
const KEY = new URL('./shared-scorecard', document.baseURI).href;
export default function SharedScorecard() {
  const [sp, setSp] = useSearchParams(); const [f, setF] = useState<File | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  useEffect(() => { if (sp.get('shared') !== '1' || !('caches' in window)) return; (async () => {
    const c = await caches.open('lcl-share'); const r = await c.match(KEY); if (!r) { setMsg('Nothing was shared. Share the STUMPS PDF again from your phone.'); return; }
    const name = decodeURIComponent(r.headers.get('x-file-name') || 'scorecard.pdf'); setF(new File([await r.blob()], name, { type: 'application/pdf' })); })().catch(() => { }); }, [sp]);
  if (sp.get('shared') !== '1') return null;
  const clear = async () => { try { await (await caches.open('lcl-share')).delete(KEY); } catch { /* */ } setF(null); setSp({}); };
  return <div className="card card-pad border-gold/60 bg-gold/10">
    <b className="text-[14px]">📄 Scorecard shared from your phone</b>
    {f ? <><div className="mt-1 text-[13px] text-sub">{f.name} · {Math.round(f.size / 1024)} KB</div>
      <div className="mt-2 flex gap-2"><button className="btn-gold btn-sm" disabled={busy} onClick={async () => { setBusy(true); setMsg(''); try { await admin.scUpload(f); setMsg('Uploaded. The website publishes it within a few minutes.'); await clear(); } catch (e: any) { setMsg(e.message); } setBusy(false); }}>{busy ? <Loader2 size={14} className="animate-spin" /> : null}Upload scorecard</button><button className="btn-ghost btn-sm" onClick={clear}>Cancel</button></div></>
      : !msg ? <Loader2 className="mt-2 animate-spin" size={16} /> : null}
    {msg && <div className="mt-2 text-[13px]">{msg}</div>}
  </div>;
}
