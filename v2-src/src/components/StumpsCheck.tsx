import { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Section } from './ui';

// Admins: compare a player's numbers with his STUMPS profile. STUMPS pages can't be read from here, so the admin
// copies the STUMPS "Statistics" page (select all → copy) and pastes it; we read the tables and list every difference.
const FMTS: [string, string][] = [['T10', 'T10'], ['T20', 'T20'], ['100', '100 Ball'], ['Club', 'Club'], ['OD', 'ODI'], ['Test', 'Test']];
const STUMPS_DUCKS_FROM = '2022-03-21';   // STUMPS only counts ducks from this date
const ROSTER = 'https://stumpsapp.com/team/-OVWTiF8UqrFxsTjDhlh?tab=players';
type Row = { mat: number; inn: number; runs: number; balls: number; no: number; dk: number; f50: number; s6: number; f4: number; w: number; br: number; bb: number };
const LABEL: [keyof Row, string][] = [['mat', 'Matches'], ['inn', 'Innings'], ['runs', 'Runs'], ['balls', 'Balls faced'], ['no', 'Not outs'], ['dk', 'Ducks'], ['f50', '50s'], ['s6', 'Sixes'], ['f4', 'Fours'], ['w', 'Wickets'], ['br', 'Runs given'], ['bb', 'Balls bowled']];

function ours(p: any): Record<string, Row> {
  const out: Record<string, Row> = {};
  (p.matches || []).forEach((x: any) => {
    const f = x.m.format; if (x.m.lite) return;
    const r = out[f] || (out[f] = { mat: 0, inn: 0, runs: 0, balls: 0, no: 0, dk: 0, f50: 0, s6: 0, f4: 0, w: 0, br: 0, bb: 0 });
    r.mat++;
    x.bat.forEach(({ e }: any) => { r.inn++; r.runs += e.r || 0; r.balls += e.b || 0; r.f4 += e.f4 || 0; r.s6 += e.s6 || 0; if (!e.out) r.no++;
      if (e.out && !e.r && (x.m.date || '') >= STUMPS_DUCKS_FROM) r.dk++; if (e.r >= 50 && e.r < 100) r.f50++; });
    (x.bowl || []).forEach(({ e }: any) => { r.w += e.w || 0; r.br += e.r || 0; r.bb += e.balls || 0; });
  });
  return out;
}

// the pasted page: "Batting Statistics … T10 45 40 502 …" then "Bowling Statistics … T10 45 37 357 752 …"
function parseStumps(txt: string): Record<string, Row> | null {
  const t = txt.replace(/\s+/g, ' ');
  const bi = t.search(/Batting Statistics/i), wi = t.search(/Bowling Statistics/i), fi = t.search(/Fielding Statistics/i);
  if (bi < 0) return null;
  const tok = (s: string) => s.split(' ').filter(Boolean);
  const grab = (part: string, n: number) => { const a = tok(part), res: Record<string, string[]> = {};
    for (let i = 0; i < a.length; i++) { const k = FMTS.find(([s]) => s === a[i]); if (k && i + n < a.length + 1) { const vals = a.slice(i + 1, i + 1 + n); if (vals.every(v => /^[\d.*-]+$/.test(v))) { res[k[1]] = vals; i += n; } } }
    return res; };
  const bat = grab(t.slice(bi, wi > 0 ? wi : undefined), 14), bowl = wi > 0 ? grab(t.slice(wi, fi > 0 ? fi : undefined), 14) : {};
  if (!Object.keys(bat).length) return null;
  const n = (s?: string) => s ? parseFloat(s) || 0 : 0, out: Record<string, Row> = {};
  FMTS.forEach(([, f]) => { const b = bat[f], w = bowl[f]; if (!b && !w) return;
    // batting: Mat Inn Runs Balls HS Avg SR NOs Dks 100s 50s 30s 6s 4s · bowling: Mat Inn Balls Runs Dots Mdn Wkts Avg Eco Best SR 3w 5w 10w
    out[f] = { mat: n(b?.[0] ?? w?.[0]), inn: n(b?.[1]), runs: n(b?.[2]), balls: n(b?.[3]), no: n(b?.[7]), dk: n(b?.[8]), f50: n(b?.[10]), s6: n(b?.[12]), f4: n(b?.[13]),
      w: n(w?.[6]), br: n(w?.[3]), bb: n(w?.[2]) }; });
  return out;
}

export function StumpsCheck({ p }: { p: any }) {
  const [txt, setTxt] = useState(''); const [open, setOpen] = useState(false);
  const mine = useMemo(() => ours(p), [p]);
  const theirs = useMemo(() => txt.trim() ? parseStumps(txt) : null, [txt]);
  const diffs = useMemo(() => {
    if (!theirs) return [];
    const out: { f: string; k: string; a: number; b: number }[] = [];
    FMTS.forEach(([, f]) => { const a = mine[f], b = theirs[f]; if (!a && !b) return;
      LABEL.forEach(([k, l]) => { const x = a?.[k] || 0, y = b?.[k] || 0; if (x !== y) out.push({ f, k: l, a: x, b: y }); }); });
    return out;
  }, [mine, theirs]);
  return <Section title="Check with STUMPS" eyebrow="Admins only">
    <div className="card card-pad space-y-3 text-[13px]">
      {!open ? <button className="btn-ghost w-full" onClick={() => setOpen(true)}>Compare {p.name}'s numbers with STUMPS</button> : <>
        <ol className="list-decimal space-y-1 pl-5 text-sub">
          <li>Open <a className="text-gold underline" href={ROSTER} target="_blank" rel="noreferrer">LCL All Stars on STUMPS <ExternalLink size={12} className="inline" /></a> and tap <b>{p.name}</b>.</li>
          <li>Open his <b>Statistics</b> tab, select all the text on the page and copy it.</li>
          <li>Paste it here.</li>
        </ol>
        <textarea className="input h-24 py-2 text-[12px]" placeholder="Paste the STUMPS Statistics page here" value={txt} onChange={e => setTxt(e.target.value)} />
        {txt.trim() && !theirs && <p className="text-red">Couldn't read that. Copy the whole Statistics page, including “Batting Statistics” and “Bowling Statistics”.</p>}
        {theirs && (diffs.length ? <>
          <p><b>{diffs.length}</b> difference{diffs.length === 1 ? '' : 's'} (ours → STUMPS):</p>
          <div className="divide-y divide-line/70 rounded-xl border border-line">{diffs.map((d, i) => <div key={i} className="flex justify-between px-3 py-1.5"><span>{d.f === 'Club' ? 'LCL (Club)' : d.f} · {d.k}</span><span><b>{d.a}</b> → <b className="text-gold">{d.b}</b></span></div>)}</div>
          <p className="text-[12px] text-mute">Usual reasons: a scorecard not uploaded yet (matches, runs and wickets lower on our site), a scorecard with missing bowling (see Admin → Scorecard health check), or the player under another name in a scorecard. Ducks here are counted from 21 Mar 2022, the same as STUMPS.</p>
        </> : <p className="rounded-lg bg-pitch/10 p-2">✅ Everything matches STUMPS in every format.</p>)}
      </>}
    </div>
  </Section>;
}
