// @ts-nocheck
/* LCL statistics engine — the same code the main LCL website runs (copied from index.html, unchanged) */
const LCLParser = (() => {
  async function pagesFromPdf(pdfjs, data) {
    const doc = await pdfjs.getDocument({ data }).promise;
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const rows = [];
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const y = it.transform[5], x = it.transform[4];
        let r = rows.find(r => Math.abs(r.y - y) < 3);
        if (!r) rows.push(r = { y, items: [] });
        r.items.push({ x, s: it.str.trim() });
      }
      rows.sort((a, b) => b.y - a.y);
      rows.forEach(r => r.items.sort((a, b) => a.x - b.x));
      pages.push({ width: vp.width, rows });
    }
    return pages;
  }

  const join = r => r.items.map(i => i.s).join(' ').replace(/\s+/g, ' ').trim();
  const num = s => (s === undefined || s === null || s === '' ? 0 : parseFloat(s));
  const oversToBalls = o => { const [a, b] = String(o).split('.'); return (+a) * 6 + (+(b || 0)); };
  const cleanName = n => n.replace(/\s*\((c|wk|c\s*&\s*wk|vc)\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
  const isCaptain = n => /\((c|c\s*&\s*wk)\)/i.test(n);
  const isKeeper = n => /\((wk|c\s*&\s*wk)\)/i.test(n);

  function mapFormat(f, overs) {
    const s = (f || '').toLowerCase();
    if (/test/.test(s)) return 'Test';
    if (/t10/.test(s)) return 'T10';
    if (/t20/.test(s)) return 'T20';
    if (/100|hundred/.test(s)) return '100 Ball';
    if (/club/.test(s)) return 'Club';
    if (/odi|one day|50/.test(s)) return 'ODI';
    if (overs == 10) return 'T10';
    if (overs == 20) return 'T20';
    if (overs == 50) return 'ODI';
    return f || 'Other';
  }

  function parseDate(t) {
    const m = /(\d{1,2}) (\w{3})\w* (\d{4})(?: (\d{1,2}):(\d{2}) ?(AM|PM)?)?/i.exec(t || '');
    if (!m) return null;
    const mon = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[2].toLowerCase());
    let h = +(m[4] || 0); if (m[6] && /pm/i.test(m[6]) && h < 12) h += 12; if (m[6] && /am/i.test(m[6]) && h == 12) h = 0;
    const p = n => String(n).padStart(2, '0');
    return `${m[3]}-${p(mon + 1)}-${p(m[1])}T${p(h)}:${p(m[5] || 0)}`;
  }

  const DISMISSAL = /^(.*?)\s+(not out|retired.*|absent.*|lbw .+|c & b .+|c .+ b .+|st .+ b .+|run out.*|hit wicket.*|obstructing.*|handled.*|timed out.*|b .+)$/i;

  function parseBattingLine(line) {
    const m = /^(.*\S)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+|-)$/.exec(line);
    if (!m) return null;
    const pre = m[1];
    let name = pre, dis = '';
    const d = DISMISSAL.exec(pre);
    if (d) { name = d[1]; dis = d[2]; }
    const notOut = /^(not out|retired|absent)/i.test(dis);
    let bowler = null;
    const bm = /(?:^|\s)b (.+)$/.exec(dis) || /^(?:lbw|hit wicket|c & b) (.+)$/i.exec(dis);
    if (bm) bowler = bm[1].trim();
    // How the batter got out is kept as written on the scorecard. Fielding is not tracked, so no fielder is recorded.
    const kind = !dis ? 'unknown' : notOut ? (/retired/i.test(dis) ? 'retired' : 'not out')
      : /^lbw/i.test(dis) ? 'lbw' : /^c & b/i.test(dis) ? 'caught' : /^c /i.test(dis) ? 'caught'
      : /^st /i.test(dis) ? 'stumped' : /^run out/i.test(dis) ? 'run out' : /^hit wicket/i.test(dis) ? 'hit wicket'
      : /^b /i.test(dis) ? 'bowled' : 'other';
    return {
      name: cleanName(name), captain: isCaptain(name), keeper: isKeeper(name), dis, kind,
      out: !notOut, bowler,
      r: +m[2], b: +m[3], f4: +m[4], s6: +m[5]
    };
  }

  function parseBowlingLine(line) {
    const m = /^(.*\S)\s+(\d+(?:\.\d)?)\s+(\d+)\s+(\d+)\s+(\d+)\s+([\d.]+|-)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/.exec(line);
    if (!m) return null;
    return {
      name: cleanName(m[1]), captain: isCaptain(m[1]), o: m[2], balls: oversToBalls(m[2]), m: +m[3], r: +m[4], w: +m[5],
      dots: +m[7], f4: +m[8], s6: +m[9], wd: +m[10], nb: +m[11]
    };
  }

  function parse(pages) {
    const warnings = [];
    const lines = [];
    pages.forEach((p, pi) => p.rows.forEach(r => lines.push({ t: join(r), page: pi, row: r })));
    const all = lines.map(l => l.t);
    const getField = label => {
      const l = all.find(t => t.startsWith(label + ' ') || t === label);
      return l ? l.slice(label.length).trim() : '';
    };
    const m = {
      source: 'STUMPS',
      id: getField('Match ID'),
      tournament: getField('Tournament'),
      club: getField('Club'),
      title: getField('Match Title'),
      formatRaw: getField('Match Format'),
      oversLimit: num(getField('Overs')) || null,
      venue: getField('Venue'),
      dateText: getField('Date & Time'),
      tossText: getField('Toss'),
      scorer: getField('Scorer'),
      innings: [], warnings
    };
    m.format = mapFormat(m.formatRaw, m.oversLimit);
    if (m.format === '100 Ball') { m.oversLimit = null; m.ballsLimit = 100; }
    if (!m.oversLimit && m.format !== '100 Ball') m.oversLimit = { T10: 10, T20: 20, ODI: 50 }[m.format] || null;
    m.date = parseDate(m.dateText);
    const tm = /^(.+?) (?:Opted|Elected|chose) To (Bat|Bowl|Field)/i.exec(m.tossText);
    m.toss = tm ? { team: tm[1].trim(), decision: /bat/i.test(tm[2]) ? 'bat' : 'bowl' } : null;

    // Result + Player of the Match from the right-hand column of page 1
    const p1 = pages[0];
    const right = [];
    p1.rows.forEach(r => r.items.forEach(i => { if (i.x > p1.width * 0.55) right.push(i.s); }));
    const ri = right.findIndex(s => /^Result$/i.test(s));
    const pi = right.findIndex(s => /^Player Of The Match$/i.test(s));
    m.resultText = ri >= 0 ? right.slice(ri + 1, pi > ri ? pi : ri + 3).join(' ').replace(/\s+/g, ' ').trim() : '';
    m.potm = pi >= 0 && right[pi + 1] ? cleanName(right[pi + 1]) : null;
    const res = /^(.+?) won by (an innings and )?(\d+) (run|wicket)s?/i.exec(m.resultText);
    if (res) m.result = { type: res[4].toLowerCase() === 'run' ? 'runs' : 'wickets', winner: res[1].trim(), margin: +res[3], ...(res[2] ? { innings: true } : {}) };
    else if (/^(.+?) won the match/i.test(m.resultText)) m.result = { type: 'other', winner: /^(.+?) won/i.exec(m.resultText)[1].trim() };
    else if (/super ?over/i.test(m.resultText) && /^(.+?) won/i.test(m.resultText)) m.result = { type: 'other', winner: /^(.+?) won/i.exec(m.resultText)[1].trim(), superOver: true };
    else if (/tie/i.test(m.resultText)) m.result = { type: 'tie' };
    else if (/draw/i.test(m.resultText)) m.result = { type: 'draw' };
    else if (/no result|abandon/i.test(m.resultText)) m.result = { type: 'nr' };
    else { m.result = { type: 'unknown' }; warnings.push('Could not read the result: "' + m.resultText + '"'); }

    // Innings blocks
    let cur = null, mode = null, fowBuf = [];
    const closeFow = () => {
      if (!cur) return;
      const txt = fowBuf.join(' ');
      const re = /(\d+)-(\d+) \(([^,()]+?), (\d+\.\d+|\d+)\)/g; let f;
      while ((f = re.exec(txt))) cur.fow.push({ score: +f[1], wkt: +f[2], name: cleanName(f[3]), over: f[4] });
      fowBuf = [];
    };
    for (const L of lines) {
      const t = L.t;
      const h = /^(.+?)(?: - (\d)\w{2} Innings)? R B 4s 6s SR$/.exec(t);
      if (h) {
        closeFow();
        cur = { team: h[1].trim(), batting: [], bowling: [], fow: [], extras: 0, total: 0, wkts: 0, overs: '0', balls: 0 };
        m.innings.push(cur); mode = 'bat'; continue;
      }
      if (!cur) continue;
      // page header/footer lines: a table can continue on the next page, so keep the current mode
      if (/^Match report created from/i.test(t) || /^Download 'STUMPS/i.test(t) || /^STUMPS$/.test(t)) continue;
      if (/^Over Comparison$/i.test(t)) { if (mode === 'fow') closeFow(); mode = null; continue; }
      if (/^Bowler O M R W/i.test(t)) { if (mode === 'fow') closeFow(); mode = 'bowl'; continue; }
      if (mode === 'bat') {
        { const ex2 = /^Extras\s*\(([^)]*)\)\s*(\d+)\s+(Overs|Balls)\s+([\d.]+)/.exec(t);
          if (ex2) { cur.extras = +ex2[2]; cur.extrasText = '(' + ex2[1].trim() + ')';
            if (ex2[3] === 'Balls') { cur.balls = +ex2[4]; cur.overs = Math.floor(cur.balls / 6) + (cur.balls % 6 ? '.' + cur.balls % 6 : ''); }
            else { cur.overs = ex2[4]; cur.balls = oversToBalls(ex2[4]); } continue; } }
        const ex = /^Extras\s+(\d+)(.*?)Overs\s+([\d.]+)/.exec(t);
        if (ex) { cur.extras = +ex[1]; cur.extrasText = ex[2].trim(); cur.overs = ex[3]; cur.balls = oversToBalls(ex[3]); continue; }
        const exb = /^Extras\s+(\d+)(.*?)Balls\s+(\d+)/.exec(t);
        if (exb) { cur.extras = +exb[1]; cur.extrasText = exb[2].trim(); cur.balls = +exb[3]; cur.overs = Math.floor(cur.balls / 6) + (cur.balls % 6 ? '.' + cur.balls % 6 : ''); continue; }
        const to = /^Total\s+(\d+)\/(\d+)/.exec(t);
        if (to) { cur.total = +to[1]; cur.wkts = +to[2]; continue; }
        if (/^Fall Of Wickets/i.test(t)) { mode = 'fow'; continue; }
        if (/^Bowler O M R W/i.test(t)) { mode = 'bowl'; continue; }
        const b = parseBattingLine(t);
        if (b) cur.batting.push(b);
        continue;
      }
      if (mode === 'fow') {
        if (/^Bowler O M R W/i.test(t)) { closeFow(); mode = 'bowl'; continue; }
        fowBuf.push(t); continue;
      }
      if (mode === 'bowl') {
        const bw = parseBowlingLine(t);
        if (bw && m.format === '100 Ball' && !/\./.test(bw.o)) { bw.balls = +bw.o; bw.o = Math.floor(bw.balls / 6) + (bw.balls % 6 ? '.' + bw.balls % 6 : ''); }
        if (bw) cur.bowling.push(bw);
      }
    }
    closeFow();
    m.innings.forEach((inn, i) => {
      inn.num = i + 1;
      inn.batting.forEach(b => { b.placeholder = /^sub$/i.test(b.name) && b.b === 0 && b.r === 0; });
    });
    m.teams = [];
    m.innings.forEach(i => { if (!m.teams.includes(i.team)) m.teams.push(i.team); });
    m.innings.forEach(i => { i.opp = m.teams.find(t => t !== i.team) || null; });

    // Over-by-over (T10 report page)
    parseOvers(pages, m, warnings);
    validate(m, warnings);
    return m;
  }

  const BALL = /^(\d+|W|\d*(?:wd|nb|lb|b|w)\d*|Wd|NB)$/i;
  function parseOvers(pages, m, warnings) {
    const page = pages.find(p => p.rows.some(r => join(r) === 'Over Comparison'));
    if (!page) return;
    const hi = page.rows.findIndex(r => join(r) === 'Over Comparison');
    const head = page.rows[hi + 1];
    if (!head || head.items.length < 2) return;
    const split = page.width / 2;
    const cols = [[], []];
    for (const r of page.rows.slice(hi + 2)) {
      const L = r.items.filter(i => i.x < split).map(i => i.s).join(' ').trim();
      const R = r.items.filter(i => i.x >= split).map(i => i.s).join(' ').trim();
      if (L) cols[0].push(L); if (R) cols[1].push(R);
    }
    const teamsHead = head.items.map(i => i.s);
    cols.forEach((col, ci) => {
      const inn = m.innings.find(i => i.team === teamsHead[ci]) || m.innings[ci];
      if (!inn) return;
      const overs = []; let expect = true, bad = false;
      for (const t of col) {
        if (/^Match report created/i.test(t) || /^Download/i.test(t)) break;
        const toks = t.split(/\s+/);
        if (expect && toks.length && toks.every(x => BALL.test(x))) { overs.push(toks); expect = false; continue; }
        if (/^Overs [\d.]+ Runs \d+ Score \d+-\d+/.test(t)) { if (expect) bad = true; expect = true; }
      }
      if (overs.length && !bad) inn.overSeq = overs;
    });
  }

  // T10: rebuild who faced each ball (fixed-end "Sub" never faces)
  function ballByBall(m, inn, warnings) {
    if (!inn.overSeq) return;
    const order = inn.batting.filter(b => !b.placeholder);
    const stats = order.map(b => ({ name: b.name, r: 0, b: 0, seq: [] }));
    let ci = 0, ok = true;
    for (const over of inn.overSeq) for (const tok of over) {
      const s = stats[ci]; if (!s) { ok = false; break; }
      if (/^\d+$/.test(tok)) { s.r += +tok; s.b++; s.seq.push(s.r); }
      else if (/^W$/i.test(tok)) { s.b++; s.seq.push(s.r); ci++; }
      else { ok = false; break; }
    }
    if (ok) ok = stats.every((s, i) => s.r === order[i].r && s.b === order[i].b);
    if (!ok) { warnings.push(`${inn.team}: ball-by-ball did not match the scorecard, so fastest-to-X is skipped for this innings`); return; }
    inn.ballData = true;
    stats.forEach((s, i) => {
      const b = order[i];
      for (const t of [25, 50, 75, 100]) {
        const k = s.seq.findIndex(v => v >= t);
        if (k >= 0) b['to' + t] = k + 1;
      }
    });
  }

  function validate(m, warnings) {
    m.innings.forEach(inn => {
      const bat = inn.batting.reduce((a, b) => a + b.r, 0);
      if (bat + inn.extras !== inn.total) warnings.push(`${inn.team} innings ${inn.num}: batting runs + extras (${bat + inn.extras}) ≠ total ${inn.total}`);
      const bowl = inn.bowling.reduce((a, b) => a + b.r, 0);
      if (bowl > inn.total) warnings.push(`${inn.team} innings ${inn.num}: bowlers' runs (${bowl}) exceed the total ${inn.total}`);
      if (inn.fow.length !== inn.wkts) warnings.push(`${inn.team} innings ${inn.num}: ${inn.fow.length} fall-of-wicket entries for ${inn.wkts} wickets`);
      const bb = inn.bowling.reduce((a, b) => a + b.balls, 0);
      if (bb !== inn.balls) warnings.push(`${inn.team} innings ${inn.num}: bowlers' overs don't add up to ${inn.overs}`);
      if (inn.overSeq && m.format === 'T10') ballByBall(m, inn, warnings);
    });
    if (!m.id) warnings.push('No STUMPS Match ID found');
    if (!m.innings.length) warnings.push('No innings found — is this a STUMPS match report?');
  }

  return { pagesFromPdf, parse, oversToBalls };
})();
if (typeof module !== 'undefined') module.exports = LCLParser;

/* LCL engines: model, statistics, records, milestones, awards, rankings, legends */
const LCL = (() => {
  const KNOWN = {
    INDIA: ['India', 'IND'], IRELAND: ['Ireland', 'IRL'], ENGLAND: ['England', 'ENG'], NEWZEALAND: ['New Zealand', 'NZ'],
    SRILANKA: ['Sri Lanka', 'SL'], SOUTHAFRICA: ['South Africa', 'RSA'], AUSTRALIA: ['Australia', 'AUS'], PAKISTAN: ['Pakistan', 'PAK'],
    BANGLADESH: ['Bangladesh', 'BAN'], AFGHANISTAN: ['Afghanistan', 'AFG'], WESTINDIES: ['West Indies', 'WI'], UAE: ['UAE', 'UAE'],
    OMAN: ['Oman', 'OMA'], NEPAL: ['Nepal', 'NEP'], SCOTLAND: ['Scotland', 'SCO'], NETHERLANDS: ['Netherlands', 'NED'],
    ZIMBABWE: ['Zimbabwe', 'ZIM'], LUCKNOWSUPERGAINTS: ['Lucknow Super Giants', 'LSG'], LUCKNOWSUPERGIANTS: ['Lucknow Super Giants', 'LSG'], RISINGPUNESUPERGAINT: ['Rising Pune Supergiant', 'RPS'], SYDNEYSIXSERS: ['Sydney Sixers', 'SS'], USA: ['USA', 'USA'], CANADA: ['Canada', 'CAN'], KENYA: ['Kenya', 'KEN']
  };
  const DOMESTIC_KNOWN = new Set(['LUCKNOWSUPERGAINTS', 'LUCKNOWSUPERGIANTS', 'RISINGPUNESUPERGAINT', 'SYDNEYSIXSERS']);
  const titleCase = s => s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
  const keyOf = n => (n || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const slug = s => keyOf(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const oversToBalls = o => { const [a, b] = String(o).split('.'); return (+a) * 6 + (+(b || 0)); };
  const ballsToOvers = b => `${Math.floor(b / 6)}.${b % 6}`;
  const KO = /final|semi|qualifier|eliminator|quarter/i;
  const FINAL = /\bfinal\b/i, NOT_FINAL = /semi|quarter|qualifier|eliminator/i;

  function teamInfo(raw, cfg) {
    const c = (cfg.teams || {})[raw];
    let base = raw.replace(/\s+LCL$/i, '').replace(/\s+/g, '').toUpperCase();
    if (!KNOWN[base] && /(.)\1$/.test(base) && KNOWN[base.slice(0, -1)]) base = base.slice(0, -1);
    else if (!KNOWN[base] && /(.)\1$/.test(base) && base.length > 3) base = base.slice(0, -1);
    const k = KNOWN[base];
    const name = (c && c.name) || (k ? k[0] : titleCase(raw.replace(/\s+LCL$/i, '').replace(/(.)\1$/i, '$1')));
    const words = name.split(/\s+/).filter(Boolean);
    const code = (c && c.code) || (k ? k[1] : words.length > 1 ? words.map(w => w[0]).join('').toUpperCase().slice(0, 4) : name.slice(0, 3).toUpperCase());
    return { raw, name, code, id: code.toLowerCase(), intl: !!k && !DOMESTIC_KNOWN.has(base) };
  }

  function tourInfo(raw, cfg, hint, cl) {
    cl = cl || classify(raw, '', cfg);
    const key = slug(cl.competition + ' ' + cl.edition);
    const c = (cfg.tournaments || {})[key] || (cfg.tournaments || {})[raw] || {};
    const name = c.name || (cl.series ? cl.edition : `${cl.competition} ${cl.edition}`);
    return {
      raw, key, name,
      competition: c.competition || cl.competition, edition: cl.edition, note: c.note || null, qualified: c.qualified || null, series: c.series != null ? !!c.series : !!cl.series, pairSeries: !!c.pairSeries, order: cl.order || 0,
      category: c.category || (cl.series || c.series ? 'International' : hint) || 'International',
      tier: +(c.tier || (cl.series ? 2 : 1)),
      type: c.type || (cl.series || c.series ? 'Series' : 'League'),
      pointsWin: c.pointsWin != null ? +c.pointsWin : 2,
      pointsTie: c.pointsTie != null ? +c.pointsTie : 1,
      champion: c.champion || null,
      founded: c.founded || null
    };
  }

  // ---------- domestic leagues ----------
  // STUMPS scores every domestic competition as "Club" (or "100"), so a domestic match is labelled by its league, not its
  // STUMPS format. The admin sets the short name per competition (config.leagues), e.g. "Big Bash League" -> "BBL".
  const DEFAULT_LEAGUES = { 'Legendary Cricket League': 'LCL', 'The Hundred': 'The Hundred' };
  function leagueOf(comp, cfg) { const L = (cfg && cfg.leagues) || {}; return L[comp] || DEFAULT_LEAGUES[comp] || comp; }
  // what a match's format is called on the site: the league for domestic matches, the international format otherwise
  const fmtLabel = m => (m && m._cat === 'Domestic' && m._tour && m._tour.league) ? m._tour.league : FMT_NAME(m.format);
  // ---------- competition grouping ----------
  // Turns a raw STUMPS tournament name into competition + edition, so seasons of one competition group together.
  const SEASONAL = [
    [/^(LEGENDARY CRICKET LEAGUE|LCL)( SEASON| S)?\s*0*(\d+)?$/, 'Legendary Cricket League'],
    [/^ASHES\s*(\d+)?$/, 'Ashes'],
    [/^HUNDRED TOURNAMENT( SEASON)?\s*(\d+)?$/, 'The Hundred']
  ];
  const YEARLY = [
    [/^(LCL )?WORLD TEST CHAMPIONSHIP/, 'World Test Championship'],
    [/^(LCL )?CHAMPIONS TROPHY/, 'Champions Trophy'],
    [/^(LCL )?T20I? WORLD CUP/, 'LCL T20 World Cup'],
    [/^(LCL )?ODI WORL?D CUP/, 'LCL ODI World Cup'],
    [/^(LCL )?T10 WORLD CUP/, 'LCL T10 World Cup'],
    [/^T10 INTERNATIONAL LEAGUE/, 'T10 International League'],
    [/^TRI[\s-]*NATION SERIES|^TRI SERIES/, 'Tri-Nation Series'],
    [/^SENA CUP/, 'SENA Cup'],
    [/^ASIA CUP/, 'Asia Cup'],
    [/^CO[CK]O[\s-]*COLA CUP/, 'Coca-Cola Cup'],
    [/^CONTINENTAL CUP/, 'Continental Cup'],
    [/^T20 CHALLENGE TROPHY/, 'T20 Challenge Trophy']
  ];
  const SERIES = /\bTOUR\b|\bVS\.?\b| V /;
  function classify(raw, firstYear, cfg) {
    const U = String(raw).toUpperCase().replace(/\s+/g, ' ').trim();
    const ov = (cfg.competitions || {})[U];
    if (ov) return { competition: ov.competition, edition: ov.edition || String(firstYear), series: !!ov.series };
    for (const [re, name] of SEASONAL) {
      const m = re.exec(U); if (!m) continue;
      const n = m[3] || m[2] || m[1]; const num = /^\d+$/.test(n || '') ? +n : 1;
      return { competition: name, edition: 'Season ' + num, order: num };
    }
    for (const [re, name] of YEARLY) {
      if (!re.test(U)) continue;
      const y = /((?:19|20)\d{2})(?:\s*-\s*(\d{2,4}))?/.exec(U);
      return { competition: name, edition: y ? (y[2] ? `${y[1]}-${y[2].slice(-2)}` : y[1]) : String(firstYear) };
    }
    if (SERIES.test(U)) {
      const C = { NEWZEALAND: 'New Zealand', NEWZLAND: 'New Zealand', 'NEW ZEALAND': 'New Zealand', SRILANKA: 'Sri Lanka', 'SRI LANKA': 'Sri Lanka', 'SRI LANKAN': 'Sri Lanka', SL: 'Sri Lanka', RSA: 'South Africa', 'SOUTH AFRICA': 'South Africa', AUS: 'Australia', AUSTRALIA: 'Australia', IND: 'India', INDIA: 'India', IRE: 'Ireland', IRELAND: 'Ireland', ENGLAND: 'England', AFGHANISTAN: 'Afghanistan' };
      let t = U.replace(/\b(NEW ZEALAND|NEWZEALAND|NEWZLAND|SRI LANKAN|SRI LANKA|SRILANKA|SOUTH AFRICA|RSA|SL|AUS|AUSTRALIA|IND|INDIA|IRE|IRELAND|ENGLAND|AFGHANISTAN)\b/g, m => '\u0001' + C[m] + '\u0002');
      t = t.replace(/\bTOUR (?!OF)/, 'TOUR OF ').replace(/\bVS\.?\b/, 'v');
      t = t.split(/(\u0001[^\u0002]*\u0002)/).map(x => x.startsWith('\u0001') ? x.slice(1, -1) : titleCase(x)).join('');
      t = t.replace(/\bOf\b/g, 'of').replace(/\bV\b/g, 'v').replace(/\bT20i\b/gi, 'T20I').replace(/\bOdi\b/g, 'ODI').replace(/\bT(\d+)\b/g, 'T$1').replace(/\s+/g, ' ').trim();
      return { competition: 'International series', edition: t + (/(19|20)\d{2}/.test(U) ? '' : ' ' + firstYear), series: true };
    }
    const y = /((?:19|20)\d{2})/.exec(U);
    const base = titleCase(U.replace(/\s*((?:19|20)\d{2})(\s*-\s*\d{2,4})?\s*/, ' ').trim()).replace(/\bLcl\b/g, 'LCL').replace(/\bT(\d+)i?\b/gi, 'T$1');
    return { competition: base, edition: y ? y[1] : String(firstYear) };
  }

  // ---------- results-only matches from STUMPS team pages ----------
  const MONS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  function liteDate(s) {
    const m = /(\d{1,2}) (\w+) (\d{4})/.exec(s || ''); if (!m) return null;
    const mo = MONS[m[2].toLowerCase().slice(0, 4)] || MONS[m[2].toLowerCase().slice(0, 3)]; if (!mo) return null;
    return `${m[3]}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}T12:00`;
  }
  function liteInnings(score, team, opp, fmt) {
    // "77-5 (7.2)"  or  "131-10 & 154-10"  or "251-10"
    return String(score || '').split('&').map(s => s.trim()).filter(Boolean).map(s => {
      const m = /^(\d+)-(\d+)(?:\s*\(([\d.]+)\))?/.exec(s); if (!m) return null;
      return { team, opp, total: +m[1], wkts: +m[2], overs: m[3] || '', balls: m[3] ? oversToBalls(m[3]) : 0, batting: [], bowling: [], fow: [], extras: 0, lite: true };
    }).filter(Boolean);
  }
  function liteMatch(h) {
    const date = liteDate(h.date); if (!date || !h.a || !h.b) return null;
    const format = /test/i.test(h.format) ? 'Test' : /t10/i.test(h.format) ? 'T10' : /t20/i.test(h.format) ? 'T20' : /odi|one day|50/i.test(h.format) ? 'ODI' : /100/i.test(h.format) ? '100 Ball' : /club/i.test(h.format) ? 'Club' : h.format;
    const tt = String(h.tournament || ''); const cut = tt.lastIndexOf(' - ');
    const tourRaw = (cut > 0 ? tt.slice(0, cut) : tt).trim();
    const venue = cut > 0 ? tt.slice(cut + 3).trim() : '';
    const r = h.result || '';
    let result;
    const w = /^(.+?) won by (?:an innings and )?(\d+) (run|wicket)/i.exec(r);
    if (w) result = { type: /run/i.test(w[3]) ? 'runs' : 'wickets', winner: w[1].trim(), margin: +w[2], innings: /innings/i.test(r) };
    else if (/^(.+?) won/i.test(r)) result = { type: 'other', winner: /^(.+?) won/i.exec(r)[1].trim() };
    else if (/draw/i.test(r)) result = { type: 'draw' };
    else if (/tie/i.test(r)) result = { type: 'tie' };
    else if (/no result|abandon/i.test(r)) result = { type: 'nr' };
    else result = { type: 'unknown' };
    const ia = liteInnings(h.as, h.a, h.b, format), ib = liteInnings(h.bs, h.b, h.a, format);
    let innings;
    const winnerIsA = result.winner && result.winner.toUpperCase() === h.a.toUpperCase();
    const bFirst = result.type === 'wickets' ? winnerIsA : result.type === 'runs' ? !winnerIsA : false;
    const first = bFirst ? ib : ia, second = bFirst ? ia : ib;
    if (format === 'Test') { innings = []; const n = Math.max(first.length, second.length); for (let i = 0; i < n; i++) { if (first[i]) innings.push(first[i]); if (second[i]) innings.push(second[i]); } }
    else innings = first.concat(second);
    innings.forEach((x, i) => x.num = i + 1);
    const ol = { T10: 10, T20: 20, ODI: 50 }[format] || null;
    if (result.type === 'unknown' && /super ove/i.test(r)) result = { type: 'other', winner: (/^(.+?) won/i.exec(r) || [])[1] || null, superOver: true };
    return { id: 'h-' + slug(date.slice(0, 10) + '-' + h.a + '-' + h.b), lite: true, source: 'STUMPS website', title: h.title || '', format, oversLimit: ol, date, venue,
      tournament: tourRaw || 'Unknown tournament', teams: [h.a, h.b], result, resultText: r, status: h.status || 'Completed', innings, potm: null, warnings: [] };
  }

  const TIER = { 1: { goat: 1, legacy: 1, importance: 1, award: 1 }, 2: { goat: .7, legacy: .7, importance: .65, award: .7 }, 3: { goat: .4, legacy: .4, importance: .35, award: .4 } };

  function build(data) {
    const cfg = data.config || (data.config = {});
    cfg.tournaments = cfg.tournaments || {}; cfg.teams = cfg.teams || {}; cfg.players = cfg.players || {};
    const full = (data.matches || []).slice();
    // keep every match on one of the six format codes (a record saved as 'Club Cricket' is LCL = 'Club')
    full.forEach(m => { if (!['Test', 'ODI', 'T20', 'T10', '100 Ball', 'Club'].includes(m.format)) m.format = /club/i.test(m.format || m.formatRaw || '') ? 'Club' : m.format; });
    const sig = m => m.teams.map(t => t.toUpperCase()).sort().join('v') + '#' + m.innings.map(i => i.total).sort((a, b) => a - b).join(',');
    const day = m => Math.round(new Date((m.date || '2000-01-01').slice(0, 10) + 'T12:00').getTime() / 864e5);
    const seen = new Map(); const add = m => { const k = sig(m); if (!seen.has(k)) seen.set(k, []); seen.get(k).push(day(m)); };
    const sigW = m => m.teams.map(t => t.toUpperCase()).sort().join('v') + '#' + m.innings.map(i => i.total + '/' + i.wkts).sort().join(',');
    const seenW = new Map(); full.forEach(m => { const k = sigW(m); if (!seenW.has(k)) seenW.set(k, []); seenW.get(k).push(day(m)); });
    full.forEach(add);
    (data.history || []).forEach(h => {
      const lm = liteMatch(h);
      if (!lm) return;
      const k = sig(lm), d = day(lm);
      if ((seen.get(k) || []).some(x => Math.abs(x - d) <= 5)) return;   // STUMPS lists a match on the day it ended; PDFs on the day it started
      // identical scores AND wickets for both teams: the same match even when STUMPS dates it weeks later
      if ((seenW.get(sigW(lm)) || []).some(x => Math.abs(x - d) <= 60)) return;
      add(lm); full.push(lm);
    });
    const matches = full.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const players = new Map(), teams = new Map(), tours = new Map();
    const AL = cfg.aliases || {};
    // config.stumpsIds: { 'website name key': 'stumps profile id' } - names that share an id are one player
    // config.nameSplit: { 'name key': [{ until: 'YYYY-MM-DD', team: 'STUMPS TEAM NAME', as: 'Name' }, { as: 'Other Name' }] } - one name used by
    // two people, split by date (from/until) and/or the team they played for; the first rule that fits wins
    const SID = cfg.stumpsIds || {}, NS = cfg.nameSplit || {}, byStumps = {};
    Object.keys(SID).forEach(k => { const id = String(SID[k] || '').trim().toLowerCase(); if (id && !byStumps[id]) byStumps[id] = AL[k] ? keyOf(AL[k]) : k; });
    const canon = (name, date, team) => {
      let k = keyOf(name);
      const L = NS[k]; if (L && date) { const d = String(date).slice(0, 10), tm = String(team || '').toUpperCase(), r = L.find(x => (!x.until || d <= x.until) && (!x.from || d >= x.from) && (!x.team || (tm && String(x.team).toUpperCase() === tm))); if (r) { name = r.as; k = keyOf(name); } }
      if (AL[k]) { name = AL[k]; k = keyOf(name); }
      const id = String(SID[k] || '').trim().toLowerCase(); if (id && byStumps[id] && byStumps[id] !== k) k = byStumps[id];
      return [name, k];
    };
    const P = (name, date, team) => {
      let k; [name, k] = canon(name, date, team);
      let p = players.get(k);
      if (!p) players.set(k, p = { key: k, slug: slug(k), variants: {}, matches: [], byMatch: new Map() });
      p.variants[name] = (p.variants[name] || 0) + 1;
      return p;
    };
    const byName = new Map(), usedCodes = new Set();
    const T = (info, cat) => {
      let t = byName.get(info.name);
      if (!t) {
        let code = info.code, n = 2; while (usedCodes.has(code)) code = info.code + n++;
        usedCodes.add(code);
        t = { ...info, code, id: code.toLowerCase(), category: info.intl ? 'International' : 'Domestic', matches: [] };
        byName.set(info.name, t); teams.set(code, t);
      }
      return t;
    };
    // config.tourSplit: { 'STUMPS NAME': [{ until: 'YYYY-MM-DD', as: 'NEW NAME' }, { as: 'NEW NAME' }] } splits one STUMPS
    // tournament into several by date without touching the match records
    const SPL = cfg.tourSplit || {};
    matches.forEach(m => { const L = SPL[String(m.tournament).toUpperCase()]; m._raw = m.tournament; if (L) { const d = String(m.date || '').slice(0, 10), r = L.find(x => !x.until || d <= x.until); if (r) m._raw = r.as; } });
    const firstYear = {}, cls = {}, catHint = {};
    matches.forEach(m => { const U = m._raw.toUpperCase(); if (!firstYear[U]) firstYear[U] = (m.date || '2026').slice(0, 4); });
    matches.forEach(m => { const U = m._raw.toUpperCase(); const cl = cls[U] || (cls[U] = classify(m._raw, firstYear[U], cfg)); const k = slug(cl.competition + ' ' + cl.edition); const intl = m.teams.every(r => teamInfo(r, cfg).intl); catHint[k] = (catHint[k] === undefined ? true : catHint[k]) && intl; });
    matches.forEach(m => {
      const cl = cls[m._raw.toUpperCase()];
      const ti = tourInfo(m._raw, cfg, catHint[slug(cl.competition + ' ' + cl.edition)] ? 'International' : 'Domestic', cl);
      let tour = tours.get(ti.key);
      if (!tour) tours.set(ti.key, tour = { ...ti, matches: [] });
      tour.matches.push(m);
      if (ti.category === 'Domestic' && !tour.league) tour.league = leagueOf(tour.competition, cfg, m.format);
      m._tour = tour; m._cat = ti.category; m._tier = ti.tier; m._ko = KO.test(m.title || ''); m._final = FINAL.test(m.title || '') && !NOT_FINAL.test(m.title || '');
      m._teams = m.teams.map(r => T(teamInfo(r, cfg), ti.category));
      m._teams.forEach(t => t.matches.push(m));
      const tByRaw = r => m._teams[m.teams.indexOf(r)] || T(teamInfo(r, cfg), ti.category);
      m._winner = m.result && m.result.winner ? tByRaw(m.result.winner) : null;
      m.innings.forEach(inn => { inn._team = tByRaw(inn.team); inn._opp = inn.opp ? tByRaw(inn.opp) : null; inn._m = m; });
      const pm = (name, team, raw) => {
        const p = P(name, m.date, raw);
        let x = p.byMatch.get(m.id);
        if (!x) { x = { m, p, team, bat: [], bowl: [], potm: false }; p.byMatch.set(m.id, x); p.matches.push(x); }
        return x;
      };
      m.innings.forEach(inn => {
        inn.batting.forEach(b => { if (!b.placeholder) { const x = pm(b.name, inn._team, inn.team); x.bat.push({ e: b, inn }); if (b.captain) x.captain = true; } });
        inn.bowling.forEach(b => { const x = pm(b.name, inn._opp, inn.opp || m.teams.find(t => t !== inn.team)); x.bowl.push({ e: b, inn }); });
      });
      (m.dnb || []).forEach(d => { const x = pm(d.name, tByRaw(d.team), d.team); x.dnb = true; });
      if (m.potm) { const p = m.teams.map(t => players.get(canon(m.potm, m.date, t)[1])).find(q => q && q.byMatch.get(m.id)) || players.get(canon(m.potm, m.date)[1]); if (p && p.byMatch.get(m.id)) p.byMatch.get(m.id).potm = true; }
      if (m._final && m._winner && !tour.champion) tour._champ = m._winner;
    });
    // career source: STUMPS profile totals (default) or the uploaded Match Report PDFs only (config.statsSource = 'pdf')
    const pdfMode = cfg.statsSource === 'pdf';
    if (!pdfMode) (data.careers || []).forEach(c => { if (!c.name) return; const p = P(c.name); p.career = c; p.fmt = parseFmt(c.fmt); });
    else careersFromPdf(players, k => players.get(k) || null, cfg);
    players.forEach(p => {
      const c = cfg.players[p.key] || {};
      const vs = Object.entries(p.variants).sort((a, b) => {
        const ca = a[0] === a[0].toUpperCase(), cb = b[0] === b[0].toUpperCase();
        return (ca - cb) || (b[1] - a[1]);
      });
      p.name = c.name || vs[0][0];
      p.first = p.matches[0]; p.last = p.matches[p.matches.length - 1];
      const latest = cat => [...p.matches].reverse().find(x => x.m._cat === cat);
      const li = latest('International'), ld = latest('Domestic');
      // current international team: admin setting, then the player's own profile form, then his latest international match
      const NATN = { IND: 'India', IRE: 'Ireland', AUS: 'Australia', ENG: 'England', NZ: 'New Zealand', RSA: 'South Africa', SL: 'Sri Lanka' };
      const fNat = c.profile && NATN[c.profile.natTeam];
      p.intl = c.intl ? (teams.get(c.intl) || { name: c.intl, code: c.intl, id: c.intl.toLowerCase() }) : fNat && byName.get(fNat) ? byName.get(fNat) : li ? li.team : null;
      p.dom = c.dom ? (teams.get(c.dom) || { name: c.dom, code: c.dom, id: c.dom.toLowerCase() }) : ld ? ld.team : null;
      if (p.career && (!p.intl || !p.dom)) {
        const cteams = (p.career.teams || []).map(n => byName.get(teamInfo(n, cfg).name)).filter(Boolean);
        const I = cteams.filter(t => t.category === 'International'), D = cteams.filter(t => t.category !== 'International');
        if (!p.intl && I.length === 1) p.intl = I[0];
        if (!p.dom && D.length === 1) p.dom = D[0];
      }
    });
    // champion set in settings may be a team code or a team name
    tours.forEach(t => { if (t.champion) t._champ = teams.get(t.champion) || [...teams.values()].find(x => x.name.toLowerCase() === String(t.champion).toLowerCase()) || null; });
    FMAP = { ...DEFAULT_FMAP, ...(cfg.formatMap || {}) };
    // captaincy corrections set by the league owner: { tour, team, matches: [from, to] (tournament match numbers, optional), captain }
    (cfg.captainOverrides || []).forEach(o => {
      const t = [...tours.values()].find(t => t.name === o.tour || t.key === o.tour); if (!t) return;
      const ck = (() => { const k = keyOf(o.captain), al = (cfg.aliases || {})[k]; return al ? keyOf(al) : k; })();
      t.matches.forEach((m, i) => { const n = i + 1; if (o.matches && (n < o.matches[0] || n > o.matches[1])) return; if (m.lite) return;
        const cp = players.get(ck); if (!cp || !cp.matches.some(x => x.m === m && x.team && x.team.name === o.team)) return; // captain not in this XI: keep the scorecard's captain
        m.innings.forEach(inn => { if (!inn._team || inn._team.name !== o.team) return; inn.batting.forEach(e => { if (e.placeholder) return; const k = keyOf(e.name), al = (cfg.aliases || {})[k]; e.captain = (al ? keyOf(al) : k) === ck; }); });
        players.forEach(pl => pl.matches.forEach(x => { if (x.m === m && x.team && x.team.name === o.team) x.captain = pl.key === ck; })); });
    });
    const model = { data, cfg, matches, players, teams, tours, byId: new Map(matches.map(m => [m.id, m])), canonKey: (n, d) => canon(n || '', d)[1] };
    model.playerBySlug = new Map([...players.values()].map(p => [p.slug, p]));
    if (pdfMode) tours.forEach(t => { if (!t._champ) return; const a = awards(model, t); if (a.mvp && a.mvp[0]) { const c = a.mvp[0][0].career; if (c) c.pot = String(+c.pot + 1); } });
    model.milestones = milestones(model);
    return model;
  }

  // ---------- scope ----------
  const inScope = (m, f) => (!f.cat || f.cat === 'all' || m._cat === f.cat) && (!f.fmt || f.fmt === 'all' || m.format === f.fmt) && (!f.tour || f.tour === 'all' || m._tour.key === f.tour) && (!f.ground || m._ground === f.ground)
    && (!f.year || f.year === 'all' || String(m.date || '').slice(0, 4) === f.year) && (!f.month || f.month === 'all' || String(m.date || '').slice(5, 7) === f.month);
  const teamOk = (team, f) => !f.team || f.team === 'all' || (team && team.code === f.team);

  // ---------- statistics ----------
  function aggregate(model, f) {
    const rows = [];
    model.players.forEach(p => {
      const bat = { m: 0, inn: 0, no: 0, r: 0, b: 0, hs: -1, hsNo: false, f4: 0, s6: 0, f50: 0, f100: 0, d: 0 };
      const bowl = { inn: 0, balls: 0, r: 0, w: 0, m: 0, dots: 0, bw: -1, br: 0, w3: 0, w5: 0 };
      let mcount = 0, potm = 0;
      p.matches.forEach(x => {
        if (!inScope(x.m, f) || !teamOk(x.team, f)) return;
        mcount++; if (x.potm) potm++;
        x.bat.forEach(({ e }) => {
          bat.inn++; if (!e.out) bat.no++;
          bat.r += e.r; bat.b += e.b; bat.f4 += e.f4; bat.s6 += e.s6;
          if (e.r >= 100) bat.f100++; else if (e.r >= 50) bat.f50++;
          if (e.r === 0 && e.out) bat.d++;
          if (e.r > bat.hs || (e.r === bat.hs && !e.out)) { bat.hs = e.r; bat.hsNo = !e.out; }
        });
        x.bowl.forEach(({ e }) => {
          bowl.inn++; bowl.balls += e.balls; bowl.r += e.r; bowl.w += e.w; bowl.m += e.m; bowl.dots += e.dots;
          if (e.w >= 5) bowl.w5++; else if (e.w >= 3) bowl.w3++;
          if (e.w > bowl.bw || (e.w === bowl.bw && e.r < bowl.br)) { bowl.bw = e.w; bowl.br = e.r; }
        });
      });
      if (!mcount) return;
      bat.m = mcount;
      bat.avg = bat.inn - bat.no > 0 ? bat.r / (bat.inn - bat.no) : null;
      bat.sr = bat.b ? bat.r / bat.b * 100 : null;
      bowl.avg = bowl.w ? bowl.r / bowl.w : null;
      bowl.econ = bowl.balls ? bowl.r / (bowl.balls / 6) : null;
      bowl.sr = bowl.w ? bowl.balls / bowl.w : null;
      rows.push({ p, m: mcount, potm, bat, bowl });
    });
    // whole-career views (no tournament / team / ground / year / month picked): use the official STUMPS career totals,
    // so the Statistics page, records and the player's own profile always show the same numbers
    const act = k => f[k] && f[k] !== 'all';
    // f.scorecards: count only uploaded scorecards (the Statistics page; owner's decision, 30 Dec 2026)
    if (!f.scorecards && !act('tour') && !act('team') && !act('ground') && !act('year') && !act('month')) {
      const cat = f.cat && f.cat !== 'all' ? f.cat : null, fm = f.fmt && f.fmt !== 'all' ? f.fmt : null;
      const sid = !cat && !fm ? 'career' : !fm ? (cat === 'International' ? 'intl' : 'dom') : FMT_CAT(fm) === 'International' && cat !== 'Domestic' ? 'fmt:' + fm : null;
      if (sid) {
        const byKey = new Map(rows.map((r, i) => [r.p.key, i]));
        model.players.forEach(p => {
          const sc = playerScopes(model, p).find(o => o.id === sid); if (!sc || sc.src !== 'stumps' || !sc.s.m) return;
          const s = sc.s, i = byKey.get(p.key), old = i == null ? null : rows[i];
          const bat = { ...(old ? old.bat : {}), m: s.m, inn: s.inn, no: s.no, r: s.r, b: s.b, hs: s.hs, hsNo: s.hsNo, f4: s.f4, s6: s.s6, f50: s.f50, f100: s.f100,
            avg: s.inn - s.no > 0 ? s.r / (s.inn - s.no) : null, sr: s.b ? s.r / s.b * 100 : null };
          const bowl = { ...(old ? old.bowl : {}), inn: s.winn, balls: s.balls, r: s.rc, w: s.w, bw: s.bw, br: s.br, w5: s.w5,
            avg: s.w ? s.rc / s.w : null, econ: s.balls ? s.rc / (s.balls / 6) : null, sr: s.w ? s.balls / s.w : null };
          const row = { p, m: s.m, potm: sid === 'career' && s.potm != null ? s.potm : old ? old.potm : 0, bat, bowl, official: true };
          if (i == null) rows.push(row); else rows[i] = row;
        });
      }
    }
    return rows;
  }

  // ---------- partnerships (Test, ODI, T20 only) ----------
  const PARTNERSHIP_FORMATS = ['Test', 'ODI', 'T20'];
  function partnerships(inn) {
    if (!PARTNERSHIP_FORMATS.includes(inn._m.format)) return [];
    const order = inn.batting.filter(b => !b.placeholder);
    if (order.length < 2) return [];
    const crease = [order[0], order[1]]; let next = 2, ps = 0, pb = 0; const out = [];
    for (const f of inn.fow) {
      const balls = oversToBalls(f.over);
      out.push({ wkt: f.wkt, a: crease[0], b: crease[1], runs: f.score - ps, balls: balls - pb, inn });
      ps = f.score; pb = balls;
      const i = crease.findIndex(c => c && keyOf(c.name) === keyOf(f.name));
      if (i < 0) return out.slice(0, -1).concat([{ ...out[out.length - 1], a: null, b: null }]);
      crease[i] = order[next++] || null;
    }
    if (crease[0] && crease[1] && inn.fow.length < 10 && inn.total > ps)
      out.push({ wkt: inn.fow.length + 1, a: crease[0], b: crease[1], runs: inn.total - ps, balls: inn.balls - pb, inn, unbroken: true });
    return out;
  }

  // ---------- records ----------
  // Hat-tricks: 3+ wickets in consecutive legal deliveries by one bowler (run outs don't count).
  // Uses each wicket's ball position from the fall of wickets and the bowler named in the dismissal.
  // Consecutive for the bowler = next ball of the same over/set, or first ball of the bowler's next spell
  // (6-ball overs: next-but-one over; 100 Ball: same bowler's next set, sets of 5).
  function hatTricks(model) {
    if (model._ht) return model._ht;
    const out = [];
    model.matches.forEach(m => {
      if (m.lite) return;
      const per = m.format === '100 Ball' ? 5 : 6;
      const pos = o => { o = String(o || ''); if (per === 5) return Math.round(+o); const [a, b] = o.split('.'); return b != null ? +a * 6 + +b : +a * 6; };
      m.innings.forEach(inn => {
        const bat = new Map(inn.batting.map(b => [keyOf(b.name), b]));
        const by = new Map();
        inn.fow.forEach(f => {
          const b = bat.get(keyOf(f.name)); if (!b || !b.bowler || /run out|retired/i.test(b.kind || '')) return;
          const k = keyOf(b.bowler); if (!by.has(k)) by.set(k, { name: b.bowler, w: [] });
          by.get(k).w.push({ i: pos(f.over), v: b.name, score: f.score, wkt: f.wkt });
        });
        by.forEach(({ name, w }) => {
          w.sort((a, b) => a.i - b.i);
          let run = w.length ? [w[0]] : [];
          const flush = () => { if (run.length >= 3) out.push({ m, inn, p: model.players.get(keyOf(name)) || null, name, team: inn._opp, opp: inn._team, len: run.length, victims: run.map(x => x.v), balls: run.map(x => x.i), date: m.date, tour: m._tour }); };
          for (let j = 1; j < w.length; j++) {
            const a = w[j - 1].i, c = w[j].i, g = c - a;
            const ok = g === 1 || (a % per === 0 && c % per === 1 && (per === 6 ? g === 7 : g === 6));
            if (ok) run.push(w[j]); else { flush(); run = [w[j]]; }
          }
          flush();
        });
      });
    });
    out.forEach(h => { if (h.p) (h.p._ht = h.p._ht || []).push(h); });
    return model._ht = out.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }
  const ballLabel = (i, fmt) => fmt === '100 Ball' ? `ball ${i}` : `${Math.floor((i - 1) / 6)}.${(i - 1) % 6 + 1}`;

  function records(model, f) {
    const ms = model.matches.filter(m => inScope(m, f));
    const ind = [], bowl = [], teamInn = [], parts = [];
    ms.forEach(m => m.innings.forEach(inn => {
      if (teamOk(inn._team, f)) {
        inn.batting.forEach(e => { if (!e.placeholder) ind.push({ e, inn, m }); });
        teamInn.push({ inn, m });
        partnerships(inn).forEach(pt => parts.push(pt));
      }
      if (teamOk(inn._opp, f)) inn.bowling.forEach(e => bowl.push({ e, inn, m }));
    }));
    const top = (arr, fn, n = 1, filt) => arr.filter(filt || (() => true)).sort(fn).slice(0, n);
    const R = {};
    R.highestScore = top(ind, (a, b) => b.e.r - a.e.r || a.e.b - b.e.b, 5);
    R.bestSR = top(ind, (a, b) => b.e.r / b.e.b - a.e.r / a.e.b, 5, x => x.e.b >= 10);
    R.mostSixesInn = top(ind, (a, b) => b.e.s6 - a.e.s6 || b.e.r - a.e.r, 5, x => x.e.s6 > 0);
    R.mostFoursInn = top(ind, (a, b) => b.e.f4 - a.e.f4 || b.e.r - a.e.r, 5, x => x.e.f4 > 0);
    R.mostBoundInn = top(ind, (a, b) => (b.e.f4 + b.e.s6) - (a.e.f4 + a.e.s6), 5, x => x.e.f4 + x.e.s6 > 0);
    R.bestFigures = top(bowl, (a, b) => b.e.w - a.e.w || a.e.r - b.e.r, 5, x => x.e.w > 0);
    R.bestEcon = top(bowl, (a, b) => a.e.r / a.e.balls - b.e.r / b.e.balls, 5, x => x.e.balls >= 12);
    R.mostDotsInn = top(bowl, (a, b) => b.e.dots - a.e.dots, 5, x => x.e.dots > 0);
    R.highestTotal = top(teamInn, (a, b) => b.inn.total - a.inn.total, 5);
    R.lowestAllOut = top(teamInn, (a, b) => a.inn.total - b.inn.total, 5, x => x.inn.wkts >= allOutW(x.m, model));
    R.highestRR = top(teamInn, (a, b) => b.inn.total / b.inn.balls - a.inn.total / a.inn.balls, 5, x => x.inn.balls >= 30);
    R.highestChase = top(teamInn, (a, b) => b.inn.total - a.inn.total, 5, x => {
      const m = x.m; const last = m.innings[m.innings.length - 1];
      return x.inn === last && m.result && m.result.type === 'wickets' && m._winner === x.inn._team;
    });
    const t10 = ind.filter(x => x.m.format === 'T10' && x.inn.ballData);
    R.fastest = {};
    [25, 50, 75, 100].forEach(t => R.fastest[t] = top(t10, (a, b) => a.e['to' + t] - b.e['to' + t] || (a.m.date || '').localeCompare(b.m.date || ''), 5, x => x.e['to' + t]));
    R.hasT10Balls = t10.length > 0;
    R.partnershipsApplicable = ms.some(m => PARTNERSHIP_FORMATS.includes(m.format));
    R.partByWkt = {};
    for (let w = 1; w <= 10; w++) R.partByWkt[w] = top(parts, (a, b) => b.runs - a.runs || a.balls - b.balls, 1, p => p.wkt === w)[0] || null;
    R.topPartnerships = top(parts, (a, b) => b.runs - a.runs, 5);
    // pairs
    const pairs = new Map();
    parts.forEach(pt => {
      if (!pt.a || !pt.b) return;
      const ks = [keyOf(pt.a.name), keyOf(pt.b.name)].sort(); const k = ks.join('|');
      let x = pairs.get(k); if (!x) pairs.set(k, x = { a: model.players.get(ks[0]), b: model.players.get(ks[1]), inns: 0, runs: 0, f50: 0, f100: 0, matches: new Set() });
      x.inns++; x.runs += pt.runs; x.matches.add(pt.inn._m.id); if (pt.runs >= 100) x.f100++; else if (pt.runs >= 50) x.f50++;
    });
    R.pairs = [...pairs.values()].sort((a, b) => b.runs - a.runs).slice(0, 10);
    // cumulative
    const agg = aggregate(model, f);
    R.mostRuns = agg.filter(r => r.bat.r > 0).sort((a, b) => b.bat.r - a.bat.r).slice(0, 5);
    R.mostWkts = agg.filter(r => r.bowl.w > 0).sort((a, b) => b.bowl.w - a.bowl.w || a.bowl.r - b.bowl.r).slice(0, 5);
    R.mostSixes = agg.filter(r => r.bat.s6 > 0).sort((a, b) => b.bat.s6 - a.bat.s6).slice(0, 5);
    R.mostFours = agg.filter(r => r.bat.f4 > 0).sort((a, b) => b.bat.f4 - a.bat.f4).slice(0, 5);
    R.bestAvg = agg.filter(r => r.bat.inn >= 5 && r.bat.avg != null).sort((a, b) => b.bat.avg - a.bat.avg).slice(0, 5);
    R.mostDots = agg.filter(r => r.bowl.dots > 0).sort((a, b) => b.bowl.dots - a.bowl.dots).slice(0, 5);
    // team
    const tw = new Map();
    ms.forEach(m => m._teams.forEach(t => { if (!teamOk(t, f)) return; let x = tw.get(t.code); if (!x) tw.set(t.code, x = { t, p: 0, w: 0 }); x.p++; if (m._winner === t) x.w++; }));
    R.mostWins = [...tw.values()].filter(x => x.w).sort((a, b) => b.w - a.w).slice(0, 5);
    R.winStreaks = streaks(ms).filter(s => s.type === 'W' && teamOk(s.team, f)).sort((a, b) => b.len - a.len).slice(0, 5);
    return R;
  }

  function streaks(ms) {
    const by = new Map(), out = [];
    ms.forEach(m => m._teams.forEach(t => {
      const r = !m.result ? '?' : m.result.type === 'tie' ? 'T' : m.result.type === 'draw' ? 'D' : m.result.type === 'nr' ? 'N' : m._winner === t ? 'W' : 'L';
      let s = by.get(t.code);
      if (!s || s.type !== r) { s = { team: t, type: r, len: 0, from: m, to: m }; by.set(t.code, s); out.push(s); }
      s.len++; s.to = m;
    }));
    out.forEach(s => s.open = by.get(s.team.code) === s);
    return out;
  }

  // ---------- points tables ----------
  // Wickets that make a side all out. International formats: 10. LCL (Club): one fewer than the players
  // per side, taken as the most wickets any innings of that tournament lost (8 overs, 6-a-side with last man standing = 6 wickets).
  function allOutW(m, model) {
    if (m.format !== 'Club') return 10;
    const c = model._aoW || (model._aoW = new Map());
    if (!c.has(m.tournament)) {
      let mx = 0; (model.matches || []).forEach(x => { if (x.tournament === m.tournament) (x.innings || []).forEach(i => { if (i.wkts > mx) mx = i.wkts; }); });
      c.set(m.tournament, Math.max(6, Math.min(10, mx)));
    }
    return c.get(m.tournament);
  }
  function pointsTable(model, tour) {
    const rows = new Map();
    const row = t => { let r = rows.get(t.code); if (!r) rows.set(t.code, r = { t, p: 0, w: 0, l: 0, ti: 0, d: 0, nr: 0, pts: 0, rf: 0, bf: 0, ra: 0, ba: 0, form: [] }); return r; };
    tour.matches.forEach(m => {
      if (m._ko) return;
      m._teams.forEach(t => {
        const r = row(t); r.p++;
        const res = m.result || {};
        if (res.type === 'tie') { r.ti++; r.pts += tour.pointsTie; r.form.push('T'); }
        else if (res.type === 'draw') { r.d++; r.pts += tour.pointsTie; r.form.push('D'); }
        else if (res.type === 'nr') { r.nr++; r.pts += tour.pointsTie; r.form.push('N'); }
        else if (m._winner === t) { r.w++; r.pts += tour.pointsWin; r.form.push('W'); }
        else { r.l++; r.form.push('L'); }
      });
      if (m.format !== 'Test') m.innings.forEach(inn => {
        const full = (m.oversLimit || 0) * 6;
        const balls = inn.wkts >= allOutW(m, model) && full ? full : inn.balls;
        const a = row(inn._team), b = inn._opp ? row(inn._opp) : null;
        a.rf += inn.total; a.bf += balls; if (b) { b.ra += inn.total; b.ba += balls; }
      });
    });
    const out = [...rows.values()];
    out.forEach(r => r.nrr = r.bf && r.ba ? (r.rf / (r.bf / 6)) - (r.ra / (r.ba / 6)) : null);
    if (isWTC(tour)) { wtcApply(tour, out); return out.sort((a, b) => b.pct - a.pct || b.wpts - a.wpts || b.w - a.w); }
    return out.sort((a, b) => b.pts - a.pts || b.w - a.w || (b.nrr || 0) - (a.nrr || 0));
  }
  // WTC 2025-27: every series is worth 120 points (120 / matches per match). Win = full value, draw/tie/no result = half each, loss = 0.
  // A series = consecutive Tests between the same two teams with no more than 45 days between them. Ranked by PCT, then total points.
  function isWTC(tour) { return /test\s*championship/i.test((tour.name || '') + ' ' + (tour.competition || '') + ' ' + (tour.key || '').replace(/-/g, ' ')); }
  function wtcSeries(tour) {
    const ms = tour.matches.filter(m => !m._ko && m._teams && m._teams.length === 2).slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const open = new Map(), list = [];
    ms.forEach(m => { const k = m._teams.map(t => t.code).sort().join('|'); let s = open.get(k); const d = Date.parse(m.date || '');
      if (!s || !(d - s.last <= 45 * 864e5)) { s = { key: k, teams: m._teams.slice(), matches: [], last: d }; open.set(k, s); list.push(s); }
      s.matches.push(m); s.last = d; });
    list.forEach(s => s.value = 120 / s.matches.length);
    return list;
  }
  function wtcApply(tour, rows) {
    const by = new Map(rows.map(r => [r.t.code, r]));
    rows.forEach(r => { r.wpts = 0; r.avail = 0; r.ser = 0; });
    wtcSeries(tour).forEach(s => s.teams.forEach(t => { const r = by.get(t.code); if (!r) return; r.ser++; r.avail += 120;
      s.matches.forEach(m => { const ty = (m.result || {}).type; if (ty === 'tie' || ty === 'draw' || ty === 'nr') r.wpts += s.value / 2; else if (m._winner === t) r.wpts += s.value; }); }));
    rows.forEach(r => { r.wtc = true; r.pct = r.avail ? r.wpts / r.avail * 100 : 0; });
  }

  // ---------- milestones ----------
  const THRESH = { runs: [100, 250, 500, 1000, 2500, 5000, 7500, 10000], wkts: [10, 25, 50, 100, 200, 300], sixes: [25, 50, 100, 250, 500], matches: [10, 25, 50, 100, 200] };
  function milestones(model) {
    const out = [];
    model.players.forEach(p => p.matches.forEach(x => {
      x.bat.forEach(({ e }) => { if (e.r >= 100) out.push({ p, m: x.m, kind: 'feat', label: 'Hundred', detail: `${e.r}${e.out ? '' : '*'} (${e.b})` }); else if (e.r >= 50) out.push({ p, m: x.m, kind: 'feat', label: 'Fifty', detail: `${e.r}${e.out ? '' : '*'} (${e.b})` }); });
      x.bowl.forEach(({ e }) => { if (e.w >= 5) out.push({ p, m: x.m, kind: 'feat', label: 'Five-wicket haul', detail: `${e.w}-${e.r}` }); });
    }));
    out.sort((a, b) => (a.m.date || '').localeCompare(b.m.date || ''));
    return out;
  }
  // the player page's Career totals (STUMPS totals + every scorecard since): runs, wkts, potm, matches — used everywhere a career number is shown
  function careerNow(model, p) {
    const c = p.career; if (!c) return null;
    const memo = model._careerNow || (model._careerNow = new Map()); if (memo.has(p)) return memo.get(p);
    const v = careerNow0(model, p, c); memo.set(p, v); return v;
  }
  function careerNow0(model, p, c) {
    const s = (playerScopes(model, p).find(o => o.kind === 'career') || {}).s;
    return s ? { runs: s.r, wkts: s.w, potm: s.potm != null ? s.potm : n(c.potm), m: s.m, pot: n(c.pot) } : { runs: n(c.runs), wkts: n(c.wkts), potm: n(c.potm), m: n(c.matches), pot: n(c.pot) };
  }
  // career milestone clubs (same up-to-date career totals as the player page)
  function clubs(model) {
    const C = [['runs', [10000, 5000, 2500, 1000], 'runs'], ['wkts', [500, 250, 100], 'wickets'], ['potm', [50, 25, 10], 'Player of the Match awards']];
    return C.flatMap(([k, ts, lbl]) => ts.map((t, i) => ({ label: `${t.toLocaleString()} ${lbl}`, players: [...model.players.values()].filter(p => p.career && +careerNow(model, p)[k] >= t && (i === 0 || +careerNow(model, p)[k] < ts[i - 1])).sort((a, b) => +careerNow(model, b)[k] - +careerNow(model, a)[k]) }))).filter(c => c.players.length);
  }

  // ---------- awards ----------
  function mvpPoints(x) {
    let pts = x.potm ? 10 : 0;
    x.bat.forEach(({ e }) => pts += e.r + e.f4 + 2 * e.s6);
    x.bowl.forEach(({ e }) => pts += 25 * e.w + e.dots);
    return pts;
  }
  function teamHonours(model, tour) {
    const pt = pointsTable(model, tour);
    const fin = tour.matches.filter(m => m._final).pop();
    const runner = fin && fin._winner ? fin._teams.find(t => t !== fin._winner) : null;
    const ht = tour.matches.flatMap(m => m.innings).sort((a, b) => b.total - a.total)[0];
    const list = [];
    if (tour._champ) list.push({ id: 'champ', name: 'Champions', t: tour._champ });
    if (runner) list.push({ id: 'runner', name: 'Runners-up', t: runner });
    if (pt[0] && pt.length > 2) list.push({ id: 'top', name: 'Top of the table', t: pt[0].t, value: pt[0].wtc ? `${pt[0].pct.toFixed(2)}% PCT · ${Math.round(pt[0].wpts * 100) / 100} pts` : `${pt[0].pts} pts · ${pt[0].w} win${pt[0].w === 1 ? '' : 's'}` });
    if (ht) list.push({ id: 'total', name: 'Highest total', t: ht._team, value: `${ht.total}/${ht.wkts}${ht._m && ht._m.format === '100 Ball' && ht.balls ? ' in ' + ht.balls + ' balls' : ht.overs ? ' in ' + ht.overs + ' ov' : ''}` });
    return list;
  }
  function awards(model, tour) {
    const scorecards = tour.matches.filter(m => !m.lite).length;
    if (!scorecards) return { list: [], mvp: [], final: !!tour._champ, scorecards: 0, xi: [] };
    const f = { tour: tour.key };
    const agg = aggregate(model, f);
    const mvp = new Map();
    model.players.forEach(p => p.matches.forEach(x => { if (x.m._tour === tour) mvp.set(p, (mvp.get(p) || 0) + mvpPoints(x)); }));
    const by = (arr, fn) => arr.slice().sort(fn)[0];
    const orange = by(agg.filter(r => r.bat.r > 0), (a, b) => b.bat.r - a.bat.r || (b.bat.sr || 0) - (a.bat.sr || 0));
    const purple = by(agg.filter(r => r.bowl.w > 0), (a, b) => b.bowl.w - a.bowl.w || (a.bowl.econ || 99) - (b.bowl.econ || 99));
    const mvpTop = [...mvp.entries()].sort((a, b) => b[1] - a[1]);
    const ar = agg.filter(r => r.bat.r >= 20 && r.bowl.w >= 2).map(r => {
      let bp = 0, wp = 0; r.p.matches.forEach(x => { if (x.m._tour !== tour) return; x.bat.forEach(({ e }) => bp += e.r + e.f4 + 2 * e.s6); x.bowl.forEach(({ e }) => wp += 25 * e.w + e.dots); });
      return { r, score: bp * wp };
    }).sort((a, b) => b.score - a.score)[0];
    const sixes = by(agg.filter(r => r.bat.s6 > 0), (a, b) => b.bat.s6 - a.bat.s6);
    const w = TIER[tour.tier] ? TIER[tour.tier].award : 1;
    const list = [];
    if (orange) list.push({ id: 'orange', name: 'Orange Cap', p: orange.p, value: `${orange.bat.r} runs`, raw: orange.bat.r });
    if (purple) list.push({ id: 'purple', name: 'Purple Cap', p: purple.p, value: `${purple.bowl.w} wickets`, raw: purple.bowl.w });
    if (ar) list.push({ id: 'allround', name: 'Best All-rounder', p: ar.r.p, value: `${ar.r.bat.r} runs · ${ar.r.bowl.w} wkts` });
    if (sixes) list.push({ id: 'sixes', name: 'Most Sixes', p: sixes.p, value: `${sixes.bat.s6} sixes` });
    if (mvpTop[0]) list.unshift({ id: 'pot', name: tour._champ ? 'Player of the Tournament' : 'Leading player so far', p: mvpTop[0][0], value: `${mvpTop[0][1]} MVP pts` });
    list.forEach(a => a.weight = w);
    // Team of the Tournament: 5 best batters, 4 best bowlers, 2 best remaining by MVP points
    const pts = new Map();
    model.players.forEach(p => p.matches.forEach(x => { if (x.m._tour !== tour) return;
      const o = pts.get(p) || { p, bat: 0, bowl: 0, r: 0, w: 0, team: null }; pts.set(p, o);
      x.bat.forEach(({ e }) => { o.bat += e.r + e.f4 + 2 * e.s6; o.r += e.r; });
      x.bowl.forEach(({ e }) => { o.bowl += 25 * e.w + e.dots; o.w += e.w; });
      if (x.team) o.team = x.team; }));
    const all = [...pts.values()], xi = [], used = new Set();
    const take = (arr, n) => arr.filter(o => !used.has(o.p)).slice(0, n).forEach(o => { used.add(o.p); xi.push(o); });
    take(all.filter(o => o.r > 0).sort((a, b) => b.bat - a.bat), 5);
    take(all.filter(o => o.w > 0).sort((a, b) => b.bowl - a.bowl), 4);
    take(all.slice().sort((a, b) => (b.bat + b.bowl) - (a.bat + a.bowl)), 11 - xi.length);
    const ti = tour.matches.flatMap(m => m.innings), rpw = Math.max(5, ti.reduce((a, i) => a + i.total, 0) / Math.max(1, ti.reduce((a, i) => a + i.wkts, 0)));
    xi.forEach(o => o.role = o.w * rpw > 1.6 * o.r ? 'Bowler' : o.r > 1.6 * o.w * rpw ? 'Batter' : 'All-rounder');
    const order = { Batter: 0, 'All-rounder': 1, Bowler: 2 };
    xi.sort((a, b) => order[a.role] - order[b.role] || (b.bat + b.bowl) - (a.bat + a.bowl));
    if (mvpTop[0]) { const c = xi.find(o => o.p === mvpTop[0][0]); if (c) c.captain = true; }
    return { list, mvp: mvpTop, final: !!tour._champ, scorecards, xi: xi.length >= 6 ? xi : [] };
  }

  // ---------- rankings ----------
  const PAR = {
    T10: { sr: 150, a: 1.0, bat: 10, eco: 10, wv: 25, bowl: 30 },
    T20: { sr: 130, a: 0.8, bat: 15, eco: 8, wv: 25, bowl: 40 },
    ODI: { sr: 90, a: 0.5, bat: 20, eco: 6, wv: 30, bowl: 50 },
    Test: { sr: 100, a: 0.25, bat: 12, eco: 6, wv: 30, bowl: 50 }
  };
  const curve = x => 1000 * x / (1 + x);
  function batMP(e, fmt) { const k = PAR[fmt] || PAR.T20; const bi = e.r * Math.pow((e.b ? e.r / e.b * 100 : 0) / k.sr, k.a); return { impact: bi, mp: curve(bi / k.bat) }; }
  function bowlMP(e, fmt) { const k = PAR[fmt] || PAR.T20; const o = e.balls / 6; const boi = Math.max(0, e.w * k.wv + k.eco * o + (k.eco * o - e.r)); return { impact: boi, mp: curve(boi / k.bowl) }; }
  function importance(m) {
    const tw = (TIER[m._tier] || TIER[1]).importance;
    let f = 0.85 + 0.15 * tw;
    if (m._final) f *= 1.05; else if (m._ko) f *= 1.03;
    return f;
  }
  // the ranking tables: one per international format, one per domestic league (LCL, The Hundred, BBL ...)
  const RANK_MIN = 5, MISS_PCT = 0.03, MISS_SHARE = 0.05, MISS_CAP = 0.3;
  const INTL_FMTS = [['Test', 'Test'], ['ODI', 'ODI'], ['T20', 'T20I'], ['T10', 'T10']];
  function formTables(model) {
    const out = [], has = (c, f) => model.matches.some(m => !m.lite && m._cat === c && m.format === f);
    INTL_FMTS.forEach(([f]) => { if (has('International', f)) out.push({ key: 'I:' + f, cat: 'International', fmt: f, label: FMT_NAME(f) }); });
    const L = new Map(); model.matches.forEach(m => { if (!m.lite && m._cat === 'Domestic' && m._tour && m._tour.league) L.set(m._tour.league, (L.get(m._tour.league) || 0) + 1); });
    [...L.entries()].sort((a, b) => b[1] - a[1]).forEach(([l]) => out.push({ key: 'L:' + l, cat: 'League', fmt: l, label: l }));
    return out;
  }
  const formRank = (model, key, asOf) => { const i = key.indexOf(':'), c = key.slice(0, i), f = key.slice(i + 1); return rankings(model, c === 'L' ? 'League' : 'International', f, asOf || ''); };
  // Weekly rankings: each week runs Sunday to Saturday and is published on Tuesday at 10 PM Indian time (IST).
  // rankWeek() gives the Saturday the current published table goes up to, the week before, and the next publish time.
  function rankWeek(nowMs) {
    const IST = 5.5 * 3600e3, now = (nowMs == null ? Date.now() : nowMs) + IST, d = new Date(now);
    const day = d.getUTCDay(), mins = d.getUTCHours() * 60 + d.getUTCMinutes();
    // days back to the latest Tuesday 22:00 that has passed
    let back = (day - 2 + 7) % 7; if (back === 0 && mins < 22 * 60) back = 7;
    const tue = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back));
    const sat = new Date(tue.getTime() - 3 * 864e5), prev = new Date(sat.getTime() - 7 * 864e5), next = new Date(tue.getTime() + 7 * 864e5);
    const iso = x => x.toISOString().slice(0, 10);
    return { asOf: iso(sat), prev: iso(prev), published: iso(tue), next: iso(next), weekStart: iso(new Date(sat.getTime() - 6 * 864e5)) };
  }
  function rankings(model, cat, fmt, asOf) {
    const ms = model.matches.filter(m => !m.lite && (!asOf || String(m.date).slice(0, 10) <= asOf) && (cat === 'League' ? m._cat === 'Domestic' && m._tour && m._tour.league === fmt : (cat === 'all' || m._cat === cat) && m.format === fmt));
    if (!ms.length) return { bat: [], bowl: [], ar: [] };
    const wOf = m => recencyW(model, m.date, asOf), inMs = new Set(ms);
    const latest = ms.reduce((d, m) => String(m.date) > d ? String(m.date) : d, ''), cutoff = latest ? new Date(new Date(latest.slice(0, 10)) - 730 * 864e5).toISOString().slice(0, 10) : '';
    const res = { bat: [], bowl: [] };
    // missed matches: his current team in this table played without him (left out, rested or not available),
    // counted from his first match for that team; the reduction rule is below the player loop.
    const win0 = latest ? new Date(new Date(latest.slice(0, 10)) - 365 * 864e5).toISOString().slice(0, 10) : '';
    const byTeam = new Map(); ms.forEach(m => m._teams.forEach(t => { let a = byTeam.get(t); if (!a) byTeam.set(t, a = []); a.push(m); }));
    // the ageing clock for each player is the date of his own team's latest match in this table, so his rating only
    // changes when his team plays this format (owner's decision, 30 Dec 2026)
    const teamLast = new Map(); byTeam.forEach((list, t) => teamLast.set(t, list.reduce((d, m) => String(m.date) > d ? String(m.date) : d, '').slice(0, 10)));
    model.players.forEach(p => {
      let bs = 0, bw = 0, bi = 0, os = 0, ow = 0, oi = 0, n = 0, best = 0, bestB = 0;
      const mine0 = p.matches.filter(x => inMs.has(x.m) && x.team).sort((a, b) => String(a.m.date).localeCompare(String(b.m.date)));
      const t0 = mine0.length ? mine0[mine0.length - 1].team : null;
      const clock = (t0 && teamLast.get(t0)) || (mine0.length ? String(mine0[mine0.length - 1].m.date).slice(0, 10) : asOf);
      p.matches.forEach(x => {
        if (!inMs.has(x.m)) return; n++;
        const w = recencyW(model, x.m.date, clock), I = importance(x.m);
        x.bat.forEach(({ e }) => { if (!e.b) return; const r = Math.min(1000, batMP(e, x.m.format).mp * I); bs += w * r; bw += w; bi++; best = Math.max(best, r); });
        x.bowl.forEach(({ e }) => { if (!e.balls) return; const r = Math.min(1000, bowlMP(e, x.m.format).mp * I); os += w * r; ow += w; oi++; bestB = Math.max(bestB, r); });
      });
      // fewer than 10 innings in that skill scales the rating down (batting counts innings batted, bowling counts spells bowled; owner's decision, 30 Dec 2026)
      const ramp = k => k < 10 ? 0.5 + 0.05 * k : 1;
      // to be ranked: at least RANK_MIN innings in this table, and a match in it within 2 years of its latest match
      const mine = p.matches.filter(x => inMs.has(x.m) && x.team).sort((a, b) => String(a.m.date).localeCompare(String(b.m.date)));
      const last = mine.length ? String(mine[mine.length - 1].m.date) : '', active = last >= cutoff;
      let missed = 0, team = null, tg = 0;
      if (mine.length) {
        team = mine[mine.length - 1].team; const played = new Set(mine.map(x => x.m));
        const since = String(mine.find(x => x.team === team).m.date);
        // domestic leagues are played one season a year: count only his team's matches in its latest season;
        // internationals: his team's matches in the last 12 months
        const lastTour = cat === 'League' ? (byTeam.get(team) || []).reduce((a, m) => !a || String(m.date) > String(a.date) ? m : a, null)?._tour : null;
        const from = since > win0 || lastTour ? since : win0;
        const tm = (byTeam.get(team) || []).filter(m => String(m.date) >= from && (!lastTour || m._tour === lastTour));
        tg = tm.length; missed = tm.filter(m => !played.has(m)).length;
      }
      if (bw && bi >= RANK_MIN && active) res.bat.push({ p, base: bs / bw * ramp(bi), inns: bi, n, best: Math.round(best), last, missed, tg, team, provisional: false });
      if (ow && oi >= RANK_MIN && active) res.bowl.push({ p, base: os / ow * ramp(oi), inns: oi, n, best: Math.round(bestB), last, missed, tg, team, provisional: false });
    });
    // missed matches (owner's decision, 30 Dec 2026): squads rotate, so missing some matches is normal.
    // Free share = what the regulars in this table miss (the quarter of ranked players who miss least), and never less
    // than 1 match. Beyond that the rating drops by share, not by count, so a 24-match LCL season and a 7-match
    // T20I year are treated alike: every 10% of his team's matches missed beyond the free share takes MISS_SHARE off,
    // up to MISS_CAP.
    const shares = [...new Map([...res.bat, ...res.bowl].filter(r => r.tg).map(r => [r.p, r.missed / r.tg])).values()].sort((a, b) => a - b);
    const freeShare = shares.length ? shares[Math.floor((shares.length - 1) / 4)] : 0;
    res.freeShare = freeShare;
    [res.bat, res.bowl].forEach(l => l.forEach(r => {
      r.allowed = Math.max(1, Math.round(freeShare * r.tg)); r.excess = Math.max(0, r.missed - r.allowed);
      r.cut = r.tg ? Math.min(MISS_CAP, MISS_SHARE * 10 * r.excess / r.tg) : 0;
      r.rating = Math.round(r.base * (1 - r.cut)); delete r.base;
    }));
    res.bat.sort((a, b) => b.rating - a.rating); res.bowl.sort((a, b) => b.rating - a.rating);
    const bm = new Map(res.bowl.map(r => [r.p, r]));
    res.ar = res.bat.map(b => { const o = bm.get(b.p); return o && b.rating >= 200 && o.rating >= 200 ? { p: b.p, rating: Math.round(b.rating * o.rating / 1000), bat: b.rating, bowl: o.rating, provisional: b.provisional || o.provisional, n: b.n, missed: b.missed, excess: b.excess, allowed: b.allowed, tg: b.tg, cut: b.cut, team: b.team, last: b.last } : null; })
      .filter(Boolean).sort((a, b) => b.rating - a.rating);
    [res.bat, res.bowl, res.ar].forEach(l => l.forEach((r, i) => r.rank = i + 1));
    return res;
  }

  // ---------- legends: GOAT + Hall of Fame ----------
  function goat(model) {
    if (hasFmt(model)) return goatCareer(model);
    const rows = [];
    model.players.forEach(p => {
      let impact = 0, honours = 0; const byMonth = [];
      p.matches.forEach(x => {
        const tw = (TIER[x.m._tier] || TIER[1]).goat;
        let mi = 0;
        x.bat.forEach(({ e }) => { if (e.b) mi += batMP(e, x.m.format).mp; });
        x.bowl.forEach(({ e }) => { if (e.balls) mi += bowlMP(e, x.m.format).mp; });
        impact += mi / 1000 * tw; byMonth.push({ d: new Date((x.m.date || '2026-01-01') + ':00'), v: mi / 1000 * tw });
        if (x.potm) honours += 10 * tw;
      });
      let peak = 0;
      byMonth.forEach((a, i) => { let s = 0; for (let j = i; j < byMonth.length && (byMonth[j].d - a.d) < 1000 * 3600 * 24 * 730; j++) s += byMonth[j].v; peak = Math.max(peak, s); });
      rows.push({ p, impact, peak, honours, longevity: Math.log(1 + p.matches.length), n: p.matches.length });
    });
    const pctl = k => { const v = rows.map(r => r[k]).sort((a, b) => a - b); rows.forEach(r => r[k + 'P'] = v.length > 1 ? 100 * v.filter(x => x < r[k]).length / (v.length - 1) : 100); };
    ['impact', 'peak', 'honours', 'longevity'].forEach(pctl);
    rows.forEach(r => r.score = 0.55 * r.impactP + 0.20 * r.peakP + 0.15 * r.honoursP + 0.10 * r.longevityP);
    rows.sort((a, b) => b.score - a.score); rows.forEach((r, i) => r.rank = i + 1);
    return rows;
  }

  // GOAT from STUMPS career totals: impact = rating x innings across formats, peak = best format rating
  function goatCareer(model) {
    const R = {};
    ['Test', 'ODI', 'T20', 'T10', '100 Ball', 'Club'].forEach(fm => { const rk = careerRankings(model, 'all', fm); R[fm] = { bat: new Map(rk.bat.map(r => [r.p, r])), bowl: new Map(rk.bowl.map(r => [r.p, r])) }; });
    const rows = [];
    model.players.forEach(p => {
      if (!p.fmt || !Object.keys(p.fmt).length) return;
      let impact = 0, peak = 0, n = 0;
      Object.keys(p.fmt).forEach(fm => {
        const b = R[fm] && R[fm].bat.get(p), w = R[fm] && R[fm].bowl.get(p);
        const fw = FMT_CAT(fm) === 'International' ? 1 : 0.85;
        if (b) { impact += b.rating / 1000 * b.inns * fw; peak = Math.max(peak, b.rating); }
        if (w) { impact += w.rating / 1000 * w.inns * fw; peak = Math.max(peak, w.rating); }
        const s = p.fmt[fm]; n += Math.max(s.bat ? s.bat.mat : 0, s.bowl ? s.bowl.mat : 0);
      });
      const cn = p.career ? careerNow(model, p) : null, honours = (cn ? cn.potm * 10 + cn.pot * 30 : 0);
      rows.push({ p, impact, peak, honours, longevity: Math.log(1 + n), n });
    });
    const pctl = k => { const v = rows.map(r => r[k]).sort((a, b) => a - b); rows.forEach(r => r[k + 'P'] = v.length > 1 ? 100 * v.filter(x => x < r[k]).length / (v.length - 1) : 100); };
    ['impact', 'peak', 'honours', 'longevity'].forEach(pctl);
    rows.forEach(r => r.score = 0.55 * r.impactP + 0.20 * r.peakP + 0.15 * r.honoursP + 0.10 * r.longevityP);
    rows.sort((a, b) => b.score - a.score); rows.forEach((r, i) => r.rank = i + 1);
    return rows;
  }

  // ---------- STUMPS per-format career totals ----------
  const FMT_CODE = { OD: 'ODI', ODI: 'ODI', '100': '100 Ball', Club: 'Club', T10: 'T10', T20: 'T20', Test: 'Test' };
  // STUMPS format -> level (International / Domestic) and display name. International is format-based,
  // domestic is competition-based (STUMPS records LCL as "Club" and The Hundred as "100").
  // Admin can change or extend this (config.formatMap) without code changes.
  const DEFAULT_FMAP = {
    T10: { level: 'International', name: 'T10' }, T20: { level: 'International', name: 'T20I' },
    ODI: { level: 'International', name: 'ODI' }, Test: { level: 'International', name: 'Test' },
    Club: { level: 'Domestic', name: 'LCL' }, '100 Ball': { level: 'Domestic', name: 'The Hundred' }
  };
  let FMAP = DEFAULT_FMAP;
  const fmap = f => FMAP[f] || { level: 'International', name: f };
  const FMT_CAT = f => fmap(f).level;
  const FMT_NAME = f => fmap(f).name;
  const INTL_ORDER = ['T10', 'T20', 'ODI', 'Test'];
  const DEFAULT_STEPS = { r: 500, w: 50, f4: 50, s6: 50, m: 50 };
  const STAT_LABEL = { r: 'Runs', w: 'Wickets', f4: 'Fours', s6: 'Sixes', m: 'Matches', f100: 'Hundreds', f50: 'Fifties' };

  // ---------- multi-level career statistics ----------
  // Every player gets: Career = International + Domestic; International by format; Domestic by competition
  // (all from STUMPS totals), plus International team and International tournament totals (from scorecards).
  const blank = () => ({ m: 0, inn: 0, no: 0, r: 0, b: 0, hs: -1, hsNo: false, f4: 0, s6: 0, f50: 0, f100: 0, w: 0, winn: 0, balls: 0, rc: 0, bw: -1, br: 0, w5: 0 });
  function addInto(t, x) {
    ['m', 'inn', 'no', 'r', 'b', 'f4', 's6', 'f50', 'f100', 'w', 'winn', 'balls', 'rc', 'w5'].forEach(k => t[k] += x[k] || 0);
    if (x.hs > t.hs || (x.hs === t.hs && x.hsNo)) { t.hs = x.hs; t.hsNo = x.hsNo; }
    if (x.bw > t.bw || (x.bw === t.bw && x.br < t.br)) { t.bw = x.bw; t.br = x.br; }
    return t;
  }
  function fromFmt(s) {
    const t = blank();
    t.m = Math.max(s.bat ? s.bat.mat : 0, s.bowl ? s.bowl.mat : 0);
    if (s.bat) Object.assign(t, { inn: s.bat.inn, no: s.bat.no, r: s.bat.r, b: s.bat.b, hs: s.bat.hs, hsNo: s.bat.hsNo, f4: s.bat.f4, s6: s.bat.s6, f50: s.bat.f50, f100: s.bat.f100 });
    if (s.bowl) Object.assign(t, { w: s.bowl.w, winn: s.bowl.inn, balls: s.bowl.balls, rc: s.bowl.r, bw: s.bowl.bw, br: s.bowl.br, w5: s.bowl.w5 });
    return t;
  }
  function fromMatches(xs) {
    const t = blank();
    xs.forEach(x => {
      t.m++;
      x.bat.forEach(({ e }) => { t.inn++; if (!e.out) t.no++; t.r += e.r; t.b += e.b; t.f4 += e.f4; t.s6 += e.s6; if (e.r >= 100) t.f100++; else if (e.r >= 50) t.f50++; if (e.r > t.hs || (e.r === t.hs && !e.out)) { t.hs = e.r; t.hsNo = !e.out; } });
      x.bowl.forEach(({ e }) => { t.winn++; t.w += e.w; t.balls += e.balls; t.rc += e.r; if (e.w >= 5) t.w5++; if (e.w > t.bw || (e.w === t.bw && e.r < t.br)) { t.bw = e.w; t.br = e.r; } });
    });
    return t;
  }
  // STUMPS domestic format -> the set of leagues played in it
  function domLeagues(model) {
    if (model._domL) return model._domL; const g = new Map();
    model.matches.forEach(m => { if (m._cat !== 'Domestic' || !m._tour || !m._tour.league) return; let s = g.get(m.format); if (!s) g.set(m.format, s = new Set()); s.add(m._tour.league); });
    return model._domL = g;
  }
  // day the STUMPS career totals were collected ("collected 6 Nov 2026"); scorecards from that day on are added on top
  function stumpsCut(model) {
    if (model._cut !== undefined) return model._cut;
    const c = (model.cfg && model.cfg.stumpsAsOf) || '', src = String((model.raw && model.raw.historySource) || model.historySource || '');
    let d = /^\d{4}-\d{2}-\d{2}$/.test(c) ? c : '';
    if (!d) { const m = /collected (\d{1,2}) (\w{3})\w* (\d{4})/i.exec(src); if (m) { const mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3 + 1; if (mo > 0) d = `${m[3]}-${String(mo).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`; } }
    return model._cut = d || '2026-11-06';
  }
  function playerScopes(model, p) {
    if (p._scopes) return p._scopes;
    const out = [];
    const push = (id, kind, label, s, src, extra = {}) => { if (s && s.m > 0) out.push({ id, kind, label, s, src, ...extra }); };
    if (p.fmt && Object.keys(p.fmt).length) {
      const car = blank(), intl = blank(), dom = blank(), comps = new Map();
      // a STUMPS domestic format used by one league keeps the STUMPS totals under that league's name; when several
      // leagues share a format (LCL and BBL are both "Club"), each league is counted from its own scorecards instead
      const lg = domLeagues(model), split = new Set();
      Object.entries(p.fmt).forEach(([fm, s]) => {
        const x = fromFmt(s); addInto(car, x);
        if (FMT_CAT(fm) === 'Domestic') {
          addInto(dom, x); const L = lg.get(fm);
          if (L && L.size > 1) { split.add(fm); return; }
          const nm = L && L.size === 1 ? [...L][0] : FMT_NAME(fm); comps.set(nm, addInto(comps.get(nm) || blank(), x));
        }
        else addInto(intl, x);
      });
      if (split.size) { const g = new Map(); p.matches.filter(x => !x.m.lite && x.m._cat === 'Domestic' && split.has(x.m.format)).forEach(x => { const k = x.m._tour.league; g.set(k, (g.get(k) || []).concat([x])); }); g.forEach((xs, k) => comps.set(k, addInto(comps.get(k) || blank(), fromMatches(xs)))); }
      // STUMPS totals stop on the day they were collected: every scorecard from that day on is added on top,
      // so Career, International, each format, Domestic and each competition stay up to date automatically
      // a career taken from a later STUMPS card carries its own date (asOf): only scorecards from that day on are added
      const cut = (p.career && p.career.asOf) || stumpsCut(model), fx = {};
      // config.inSnapshot: { 'player key': ['match id', ...] } - matches on the collection day that STUMPS had already counted
      const had = new Set(((model.cfg && model.cfg.inSnapshot) || {})[p.key] || []);
      if (cut) p.matches.filter(x => !x.m.lite && String(x.m.date).slice(0, 10) >= cut && !had.has(x.m.id)).forEach(x => {
        const fm = x.m.format, t = fromMatches([x]); addInto(car, t);
        if (FMT_CAT(fm) === 'Domestic') { addInto(dom, t); if (split.has(fm)) return; const L = lg.get(fm), nm = (x.m._tour && x.m._tour.league) || (L && L.size === 1 ? [...L][0] : FMT_NAME(fm)); comps.set(nm, addInto(comps.get(nm) || blank(), t)); }
        else { addInto(intl, t); fx[fm] = addInto(fx[fm] || blank(), t); }
      });
      // Player of the Match: the STUMPS count, plus every award on a scorecard from the collection day on (as for runs and wickets)
      if (p.career) { car.potm = n(p.career.potm) + (cut ? p.matches.filter(x => !x.m.lite && x.potm && String(x.m.date).slice(0, 10) >= cut && !had.has(x.m.id)).length : 0); }
      push('career', 'career', 'Career', car, 'stumps');
      push('intl', 'intl', 'International', intl, 'stumps');
      [...new Set([...Object.keys(p.fmt), ...Object.keys(fx)])].filter(fm => FMT_CAT(fm) === 'International').sort((a, b) => (INTL_ORDER.indexOf(a) + 1 || 99) - (INTL_ORDER.indexOf(b) + 1 || 99))
        .forEach(fm => push('fmt:' + fm, 'fmt', FMT_NAME(fm), fx[fm] ? addInto(p.fmt[fm] ? fromFmt(p.fmt[fm]) : blank(), fx[fm]) : fromFmt(p.fmt[fm]), 'stumps', { parent: 'intl' }));
      push('dom', 'dom', 'Domestic', dom, 'stumps');
      [...comps.entries()].forEach(([nm, s]) => push('comp:' + nm, 'comp', nm, s, 'stumps', { parent: 'dom' }));
    }
    // no STUMPS career card for this player: Career, International, each format and Domestic come from his scorecards
    if (!(p.fmt && Object.keys(p.fmt).length)) {
      const all = p.matches.filter(x => !x.m.lite);
      push('career', 'career', 'Career', fromMatches(all), 'scorecards');
      push('intl', 'intl', 'International', fromMatches(all.filter(x => x.m._cat === 'International')), 'scorecards');
      [...new Set(all.filter(x => x.m._cat === 'International').map(x => x.m.format))].sort((a, b) => (INTL_ORDER.indexOf(a) + 1 || 99) - (INTL_ORDER.indexOf(b) + 1 || 99))
        .forEach(fm => push('fmt:' + fm, 'fmt', FMT_NAME(fm), fromMatches(all.filter(x => x.m._cat === 'International' && x.m.format === fm)), 'scorecards', { parent: 'intl' }));
      push('dom', 'dom', 'Domestic', fromMatches(all.filter(x => x.m._cat === 'Domestic')), 'scorecards');
    }
    // scorecard-based levels
    const sc = p.matches.filter(x => !x.m.lite);
    const groups = (filt, key) => { const g = new Map(); sc.filter(filt).forEach(x => { const k = key(x); if (k == null) return; g.set(k, (g.get(k) || []).concat([x])); }); return g; };
    groups(x => x.m._cat === 'International' && x.team, x => x.team.code).forEach((xs, code) => { const t = model.teams.get(code); push('team:' + code, 'team', t ? t.name : code, fromMatches(xs), 'scorecards', { parent: 'intl', team: t }); });
    groups(x => x.m._cat === 'International', x => x.m._tour.series ? 'Bilateral series' : x.m._tour.competition).forEach((xs, comp) => push('tour:' + comp, 'tour', comp, fromMatches(xs), 'scorecards', { parent: 'intl' }));
    // a league the STUMPS totals don't cover yet (no STUMPS career figures for it) still shows from its scorecards
    groups(x => x.m._cat === 'Domestic', x => x.m._tour.league).forEach((xs, nm) => {
      if (nm && !out.some(o => o.id === 'comp:' + nm)) push('comp:' + nm, 'comp', nm, fromMatches(xs), 'scorecards', { parent: 'dom' });
    });
    return p._scopes = out;
  }
  const scopeTitle = (o, stat) => {
    const L = STAT_LABEL[stat];
    if (o.kind === 'team') return `${L} for ${o.label}`;
    return `${o.label} ${L}`;
  };
  const innsFor = (s, stat) => stat === 'w' ? s.winn : stat === 'm' ? s.m : s.inn;
  function careerMilestones(model, p) {
    const steps = { ...DEFAULT_STEPS, ...(model.cfg.milestoneSteps || {}) };
    const out = [];
    playerScopes(model, p).forEach(o => Object.entries(steps).forEach(([k, step]) => {
      if (!step || step <= 0) return;
      const v = o.s[k]; if (v == null || (k === 'm' && o.src === 'stumps' && o.s.m < 1)) return;
      const reached = Math.floor(v / step) * step;
      out.push({ scope: o, stat: k, value: v, step, reached, next: reached + step, need: reached + step - v, title: scopeTitle(o, k), inns: innsFor(o.s, k) });
    }));
    return out;
  }
  // all scopes present across players, for the milestone and records pages
  function allScopes(model) {
    const m = new Map();
    model.players.forEach(p => playerScopes(model, p).forEach(o => { if (!m.has(o.id)) m.set(o.id, { id: o.id, kind: o.kind, label: o.label, src: o.src, parent: o.parent, team: o.team }); }));
    const order = { career: 0, intl: 1, fmt: 2, team: 3, tour: 4, dom: 5, comp: 6 };
    return [...m.values()].sort((a, b) => order[a.kind] - order[b.kind] || (a.kind === 'fmt' ? 0 : a.label.localeCompare(b.label)));
  }
  function scopeBoard(model, id, stat) {
    const rows = [];
    model.players.forEach(p => { const o = playerScopes(model, p).find(x => x.id === id); if (o && o.s[stat] != null && o.s[stat] > 0) rows.push({ p, o, v: o.s[stat], inns: innsFor(o.s, stat) }); });
    return rows.sort((a, b) => b.v - a.v);
  }
  function milestoneBoard(model, id, stat) {
    const steps = { ...DEFAULT_STEPS, ...(model.cfg.milestoneSteps || {}) }, step = steps[stat];
    const rows = scopeBoard(model, id, stat).filter(r => !(stat === 'm' && r.o.s.m < 1));
    const tiers = new Map();
    rows.forEach(r => { const t = Math.floor(r.v / step) * step; if (t >= step) tiers.set(t, (tiers.get(t) || []).concat([r])); });
    const next = rows.map(r => ({ ...r, next: Math.floor(r.v / step) * step + step })).map(r => ({ ...r, need: r.next - r.v })).filter(r => r.need <= Math.max(1, Math.round(step * 0.2))).sort((a, b) => a.need - b.need);
    return { step, tiers: [...tiers.entries()].sort((a, b) => b[0] - a[0]), next, rows };
  }
  const n = v => { const x = parseFloat(String(v).replace('*', '')); return isFinite(x) ? x : 0; };
  function parseFmt(fs) {
    const out = {};
    if (!fs || fs.err) return out;
    const get = f => out[f] || (out[f] = { bat: null, bowl: null });
    Object.entries(fs.bat || {}).forEach(([k, v]) => { const a = v.split(','); if (!n(a[0])) return; get(FMT_CODE[k] || k).bat = { mat: n(a[0]), inn: n(a[1]), r: n(a[2]), b: n(a[3]), hs: n(a[4]), hsNo: /\*/.test(a[4]), no: n(a[7]), d: n(a[8]), f100: n(a[9]), f50: n(a[10]), f30: n(a[11]), s6: n(a[12]), f4: n(a[13]) }; });
    Object.entries(fs.bowl || {}).forEach(([k, v]) => { const a = v.split(','); if (!n(a[0])) return; const bb = /^(\d+)-(\d+)$/.exec(a[9] || ''); get(FMT_CODE[k] || k).bowl = { mat: n(a[0]), inn: n(a[1]), balls: n(a[2]), r: n(a[3]), dots: n(a[4]), m: n(a[5]), w: n(a[6]), bw: bb ? +bb[1] : -1, br: bb ? +bb[2] : 0, w3: n(a[11]), w5: n(a[12]), w10: n(a[13]) }; });
    return out;
  }
  // Build each player's career, per format, from uploaded scorecards, in the same shape as STUMPS totals
  function careersFromPdf(players, byKey, cfg) {
    players.forEach(p => {
      const xs = p.matches.filter(x => !x.m.lite); if (!xs.length) return;
      const fmt = {};
      xs.forEach(x => { const fm = x.m.format, s = fmt[fm] || (fmt[fm] = { bat: null, bowl: null, ms: new Set() }); s.ms.add(x.m);
        x.bat.forEach(({ e }) => { if (!(e.b || e.out || e.r)) return; const b = s.bat || (s.bat = { mat: 0, inn: 0, r: 0, b: 0, hs: -1, hsNo: false, no: 0, d: 0, f100: 0, f50: 0, f30: 0, s6: 0, f4: 0 });
          b.inn++; b.r += e.r || 0; b.b += e.b || 0; b.s6 += e.s6 || 0; b.f4 += e.f4 || 0; if (!e.out) b.no++; if (e.out && !e.r) b.d++;
          if ((e.r || 0) > b.hs || ((e.r || 0) === b.hs && !e.out)) { b.hs = e.r || 0; b.hsNo = !e.out; }
          if (e.r >= 100) b.f100++; else if (e.r >= 50) b.f50++; else if (e.r >= 30) b.f30++; });
        x.bowl.forEach(({ e }) => { const w = s.bowl || (s.bowl = { mat: 0, inn: 0, balls: 0, r: 0, dots: 0, m: 0, w: 0, bw: -1, br: 0, w3: 0, w5: 0, w10: 0 });
          w.inn++; w.balls += e.balls || 0; w.r += e.r || 0; w.dots += e.dots || 0; w.m += e.m || 0; w.w += e.w || 0;
          if ((e.w || 0) > w.bw || ((e.w || 0) === w.bw && (e.r || 0) < w.br)) { w.bw = e.w || 0; w.br = e.r || 0; }
          if (e.w >= 5) w.w5++; else if (e.w >= 3) w.w3++; });
      });
      Object.entries(fmt).forEach(([fm, s]) => { const nM = s.ms.size; if (s.bat) s.bat.mat = nM; if (s.bowl) s.bowl.mat = nM;
        if (!s.bat) s.bat = { mat: nM, inn: 0, r: 0, b: 0, hs: -1, hsNo: false, no: 0, d: 0, f100: 0, f50: 0, f30: 0, s6: 0, f4: 0 }; delete s.ms; });
      p.fmt = fmt;
      const T = Object.values(fmt), sum = (k, sub) => T.reduce((a, s) => a + ((s[sub] && s[sub][k]) || 0), 0);
      const runs = sum('r', 'bat'), inn = sum('inn', 'bat'), no = sum('no', 'bat'), wk = sum('w', 'bowl'), rc = sum('r', 'bowl');
      const hs = T.map(s => s.bat).filter(Boolean).sort((a, b) => b.hs - a.hs || (b.hsNo - a.hsNo))[0], bb = T.map(s => s.bowl).filter(Boolean).sort((a, b) => b.bw - a.bw || a.br - b.br)[0];
      p.career = { id: 'pdf:' + p.key, name: p.name, source: 'pdf', matches: xs.length, runs: String(runs), bavg: inn - no > 0 ? (runs / (inn - no)).toFixed(1) : '', hs: hs && hs.hs >= 0 ? hs.hs + (hs.hsNo ? '*' : '') : '',
        wkts: String(wk), wavg: wk ? (rc / wk).toFixed(1) : '', bb: bb && bb.bw > 0 ? `${bb.bw}-${bb.br}` : '',
        potm: String(xs.filter(x => x.potm).length), pot: '0', teams: [...new Set(xs.map(x => x.team && x.team.raw).filter(Boolean))] };
    });
  }
  const hasFmt = model => [...model.players.values()].some(p => (p.fmt && Object.keys(p.fmt).length) || p.career);
  function careerAgg(model, f) {
    const rows = [];
    const allScope = (!f.fmt || f.fmt === 'all') && (!f.cat || f.cat === 'all');
    model.players.forEach(p => {
      if ((!p.fmt || !Object.keys(p.fmt).length) && p.career && allScope) {
        // overall STUMPS totals only (format breakdown not collected yet)
        const c = p.career, bb = /^(\d+)-(\d+)$/.exec(c.bb || '');
        rows.push({ p, m: null, potm: n(c.potm), source: 'overall',
          bat: { m: null, inn: null, no: null, r: n(c.runs), b: null, hs: c.hs ? n(c.hs) : -1, hsNo: /\*/.test(c.hs || ''), f4: null, s6: null, f50: null, f100: null, d: null, avg: n(c.bavg) || null, sr: null },
          bowl: { inn: null, balls: null, r: null, w: n(c.wkts), m: null, dots: null, bw: bb ? +bb[1] : -1, br: bb ? +bb[2] : 0, w3: null, w5: null, avg: n(c.wkts) ? n(c.wavg) || null : null, econ: null, sr: null } });
        return;
      }
      if (!p.fmt) return;
      const bat = { m: 0, inn: 0, no: 0, r: 0, b: 0, hs: -1, hsNo: false, f4: 0, s6: 0, f50: 0, f100: 0, d: 0 };
      const bowl = { inn: 0, balls: 0, r: 0, w: 0, m: 0, dots: 0, bw: -1, br: 0, w3: 0, w5: 0 };
      let mat = 0;
      Object.entries(p.fmt).forEach(([fm, s]) => {
        if (f.fmt && f.fmt !== 'all' && f.fmt !== fm) return;
        if (f.cat && f.cat !== 'all' && FMT_CAT(fm) !== f.cat) return;
        mat += Math.max(s.bat ? s.bat.mat : 0, s.bowl ? s.bowl.mat : 0);
        if (s.bat) { const x = s.bat; bat.inn += x.inn; bat.no += x.no; bat.r += x.r; bat.b += x.b; bat.f4 += x.f4; bat.s6 += x.s6; bat.f50 += x.f50; bat.f100 += x.f100; bat.d += x.d; if (x.hs > bat.hs || (x.hs === bat.hs && x.hsNo)) { bat.hs = x.hs; bat.hsNo = x.hsNo; } }
        if (s.bowl) { const x = s.bowl; bowl.inn += x.inn; bowl.balls += x.balls; bowl.r += x.r; bowl.w += x.w; bowl.m += x.m; bowl.dots += x.dots; bowl.w3 += x.w3; bowl.w5 += x.w5; if (x.bw > bowl.bw || (x.bw === bowl.bw && x.br < bowl.br)) { bowl.bw = x.bw; bowl.br = x.br; } }
      });
      if (!mat) return;
      // all formats: use the same up-to-date Career totals as the player page (STUMPS totals + every scorecard since)
      let cpotm = null;
      if (allScope) { const c = playerScopes(model, p).find(o => o.kind === 'career'); if (c) { const s = c.s; mat = s.m; cpotm = s.potm;
        Object.assign(bat, { inn: s.inn, no: s.no, r: s.r, b: s.b, f4: s.f4, s6: s.s6, f50: s.f50, f100: s.f100 }); if (s.hs > bat.hs || (s.hs === bat.hs && s.hsNo)) { bat.hs = s.hs; bat.hsNo = s.hsNo; }
        Object.assign(bowl, { inn: s.winn, balls: s.balls, r: s.rc, w: s.w, w5: s.w5 }); if (s.bw > bowl.bw || (s.bw === bowl.bw && s.br < bowl.br)) { bowl.bw = s.bw; bowl.br = s.br; } } }
      bat.m = mat;
      bat.avg = bat.inn - bat.no > 0 ? bat.r / (bat.inn - bat.no) : null;
      bat.sr = bat.b ? bat.r / bat.b * 100 : null;
      bowl.avg = bowl.w ? bowl.r / bowl.w : null;
      bowl.econ = bowl.balls ? bowl.r / (bowl.balls / 6) : null;
      bowl.sr = bowl.w ? bowl.balls / bowl.w : null;
      rows.push({ p, m: mat, potm: cpotm != null ? cpotm : p.career ? n(p.career.potm) : 0, bat, bowl, source: 'stumps' });
    });
    return rows;
  }
  // All-time ratings from STUMPS totals: league-average per innings scores 500, as in section 15.1
  // ---------- ranking weights (Admin can change: config.rankWeights) ----------
  const DEFAULT_RANKW = { formats: { Test: 1, ODI: 1, T20: 1, T10: 0.9, Club: 0.85, '100 Ball': 0.85 }, recency: [1, 0.5, 0.25] };
  const rankW = model => { const c = (model.cfg && model.cfg.rankWeights) || {}; return { formats: { ...DEFAULT_RANKW.formats, ...(c.formats || {}) }, recency: c.recency || DEFAULT_RANKW.recency }; };
  // last 12 months full weight, 12-24 months half, older a quarter (relative to today)
  function recencyW(model, date, asOf) {
    const d = new Date(String(date || '').slice(0, 10)); if (isNaN(d)) return rankW(model).recency[2];
    const ref = asOf ? new Date(asOf + 'T23:59:59Z').getTime() : Date.now();
    const mo = (ref - d) / (1000 * 3600 * 24 * 30.44), R = rankW(model).recency;
    return mo <= 12 ? R[0] : mo <= 24 ? R[1] : R[2];
  }
  // All formats combined: each format's all-time rating x format weight, averaged by innings in that format
  function combinedRankings(model) {
    if (model._comb) return model._comb;
    const FW = rankW(model).formats, fmts = Object.keys(FW);
    const per = fmts.map(fm => ({ fm, rk: careerRankings(model, 'all', fm) }));
    const acc = { bat: new Map(), bowl: new Map() };
    per.forEach(({ fm, rk }) => ['bat', 'bowl'].forEach(kind => rk[kind].forEach(r => {
      const a = acc[kind].get(r.p) || { p: r.p, s: 0, inns: 0, parts: [] };
      a.s += r.rating * FW[fm] * r.inns; a.inns += r.inns; a.parts.push({ fm, rating: r.rating, inns: r.inns, w: FW[fm] });
      acc[kind].set(r.p, a);
    })));
    const ramp = i => i < 20 ? 0.5 + 0.025 * i : 1;
    const res = {};
    ['bat', 'bowl'].forEach(kind => { res[kind] = [...acc[kind].values()].map(a => ({ p: a.p, rating: Math.round(a.s / a.inns * ramp(a.inns)), inns: a.inns, parts: a.parts.sort((x, y) => y.inns - x.inns), provisional: a.inns < 20 })).sort((x, y) => y.rating - x.rating); });
    const bm = new Map(res.bowl.map(r => [r.p, r]));
    res.ar = res.bat.map(b => { const o = bm.get(b.p); return o && b.rating >= 200 && o.rating >= 200 ? { p: b.p, rating: Math.round(b.rating * o.rating / 1000), bat: b.rating, bowl: o.rating, provisional: b.provisional || o.provisional, inns: b.inns } : null; }).filter(Boolean).sort((x, y) => y.rating - x.rating);
    [res.bat, res.bowl, res.ar].forEach(l => l.forEach((r, i) => r.rank = i + 1));
    res.weights = FW;
    model._comb = res; return res;
  }
  // Tournament rankings from uploaded scorecards: average match points per innings in that tournament.
  // Minimum 3 innings, or 30 balls faced / bowled.
  function tourRankings(model, tour) {
    const ms = new Set(tour.matches.filter(m => !m.lite));
    const res = { bat: [], bowl: [] };
    model.players.forEach(p => {
      let bs = 0, bi = 0, bb = 0, br = 0, os = 0, oi = 0, ob = 0, ow = 0, orc = 0;
      p.matches.forEach(x => { if (!ms.has(x.m)) return; const I = importance(x.m);
        x.bat.forEach(({ e }) => { if (!e.b) return; bs += Math.min(1000, batMP(e, x.m.format).mp * I); bi++; bb += e.b; br += e.r || 0; });
        x.bowl.forEach(({ e }) => { if (!e.balls) return; os += Math.min(1000, bowlMP(e, x.m.format).mp * I); oi++; ob += e.balls; ow += e.w || 0; orc += e.r || 0; });
      });
      if (bi >= 3 || bb >= 30) res.bat.push({ p, rating: Math.round(bs / bi), inns: bi, runs: br, balls: bb, sr: bb ? br / bb * 100 : null });
      if (oi >= 3 || ob >= 30) res.bowl.push({ p, rating: Math.round(os / oi), inns: oi, wkts: ow, balls: ob, econ: ob ? orc / (ob / 6) : null });
    });
    res.bat.sort((a, b) => b.rating - a.rating); res.bowl.sort((a, b) => b.rating - a.rating);
    const bm = new Map(res.bowl.map(r => [r.p, r]));
    res.ar = res.bat.map(b => { const o = bm.get(b.p); return o && b.rating >= 200 && o.rating >= 200 ? { p: b.p, rating: Math.round(b.rating * o.rating / 1000), bat: b.rating, bowl: o.rating, inns: b.inns } : null; }).filter(Boolean).sort((a, b) => b.rating - a.rating);
    [res.bat, res.bowl, res.ar].forEach(l => l.forEach((r, i) => r.rank = i + 1));
    return res;
  }
  function careerRankings(model, cat, fmt) {
    const rows = careerAgg(model, { cat, fmt });
    const k = PAR[fmt] || PAR.T20;
    const T = rows.reduce((a, r) => { a.r += r.bat.r; a.b += r.bat.b; a.inn += r.bat.inn; a.w += r.bowl.w; a.bb += r.bowl.balls; a.rc += r.bowl.r; a.binn += r.bowl.inn; return a; }, { r: 0, b: 0, inn: 0, w: 0, bb: 0, rc: 0, binn: 0 });
    if (!T.inn) return { bat: [], bowl: [], ar: [] };
    const srPar = T.b ? T.r / T.b * 100 : k.sr, ecoPar = T.bb ? T.rc / (T.bb / 6) : k.eco;
    const batPar = T.r / T.inn, oPar = T.binn ? T.bb / 6 / T.binn : 1;
    const bowlPar = T.binn ? (T.w / T.binn) * k.wv + ecoPar * oPar : 1;
    const ramp = i => i < 20 ? 0.5 + 0.025 * i : 1;
    const bat = [], bowl = [];
    rows.forEach(r => {
      if (r.bat.inn > 0 && r.bat.b > 0) {
        const bi = (r.bat.r / r.bat.inn) * Math.pow((r.bat.r / r.bat.b * 100) / srPar, k.a);
        bat.push({ p: r.p, rating: Math.round(curve(bi / batPar) * ramp(r.bat.inn)), inns: r.bat.inn, n: r.m, provisional: r.bat.inn < 20, runs: r.bat.r, avg: r.bat.avg, sr: r.bat.sr });
      }
      if (r.bowl.inn > 0 && r.bowl.balls > 0) {
        const o = r.bowl.balls / 6 / r.bowl.inn, rc = r.bowl.r / r.bowl.inn;
        const boi = Math.max(0, (r.bowl.w / r.bowl.inn) * k.wv + ecoPar * o + (ecoPar * o - rc));
        bowl.push({ p: r.p, rating: Math.round(curve(boi / bowlPar) * ramp(r.bowl.inn)), inns: r.bowl.inn, n: r.m, provisional: r.bowl.inn < 20, wkts: r.bowl.w, avg: r.bowl.avg, econ: r.bowl.econ });
      }
    });
    bat.sort((a, b) => b.rating - a.rating); bowl.sort((a, b) => b.rating - a.rating);
    const bm = new Map(bowl.map(r => [r.p, r]));
    const ar = bat.map(b => { const o = bm.get(b.p); return o && b.rating >= 200 && o.rating >= 200 ? { p: b.p, rating: Math.round(b.rating * o.rating / 1000), bat: b.rating, bowl: o.rating, provisional: b.provisional || o.provisional, n: b.n } : null; }).filter(Boolean).sort((a, b) => b.rating - a.rating);
    [bat, bowl, ar].forEach(l => l.forEach((r, i) => r.rank = i + 1));
    return { bat, bowl, ar, pars: { srPar, ecoPar, batPar } };
  }
  // ---------- player card: role, overall rating /100, level, market price ----------
  // Batting and bowling skill = each player's all-time rating (0-1000) in every format, weighted by innings.
  // Role from the two skills. Overall = 85% skill (best skill + 35% of the other) + 15% experience,
  // turned into a percentile among established players and scaled to 40-99. Price grows steeply with Overall.
  const LEVELS = [[94, 'Legend'], [86, 'World class'], [76, 'Star'], [64, 'Established'], [52, 'Squad player'], [0, 'Rookie']];
  const DEFAULT_MARKET = { currency: 'Cr', top: 15, floor: 0.2 };
  const DEFAULT_WEIGHTS = { skill: 85, impact: 15, exp: 0 };   // experience 0: no credit for volume alone
  const pDate = s => { const d = new Date(String(s || '').replace('Sept', 'Sep')); return isNaN(d) ? null : d; };
  // FORM: compares the player's last ~10 matches with his own career rate (runs and wickets per match).
  // Recent numbers come from the STUMPS snapshots taken at each update (data.snapshots), or uploaded scorecards.
  const FORM_BANDS = [[1.25, 'Hot', 2], [1.05, 'Good', 1], [0.8, 'Steady', 0], [0.6, 'Poor', -3], [-1, 'Out of form', -6]];
  function formOf(model, r) {
    const c = r.p.career, sc = playerScopes(model, r.p).find(o => o.id === 'career');
    const none = { label: 'Not enough recent data', adj: 0, ratio: null, n: 0 };
    if (!sc || !sc.s.m) return none;
    const now = { m: sc.s.m, r: sc.s.r, w: sc.s.w };
    let recent = null;
    const snaps = c && (model.data.snapshots || {})[c.id];
    if (snaps && snaps.length) {
      const older = snaps.filter(x => now.m - x.m >= 10);
      const base = older.length ? older[older.length - 1] : snaps[0];
      const n = now.m - base.m;
      if (n >= 5) recent = { n, r: now.r - base.r, w: now.w - base.w };
    }
    if (!recent) {   // fall back to uploaded scorecards from the last 90 days
      const xs = r.p.matches.filter(x => !x.m.lite && (Date.now() - new Date(x.m.date)) < 90 * 864e5).slice(-10);
      if (xs.length >= 5) { const t = fromMatches(xs); recent = { n: xs.length, r: t.r, w: t.w }; }
    }
    if (!recent) return none;
    const cr = now.r / now.m, cw = now.w / now.m;
    const rb = cr > 0 ? Math.min(2, (recent.r / recent.n) / cr) : 1, rw = cw > 0 ? Math.min(2, (recent.w / recent.n) / cw) : 1;
    const wb = (r.batPct + r.bowlPct) > 0 ? r.batPct / (r.batPct + r.bowlPct) : 0.5;
    const ratio = wb * rb + (1 - wb) * rw;
    const band = FORM_BANDS.find(([t]) => ratio >= t);
    return { label: band[1], adj: band[2], ratio, n: recent.n, runs: recent.r, wkts: recent.w };
  }
  // ACTIVITY: the team he played for most in his last 10 matches; if that team has played 10+ matches
  // since his last appearance for it, he is "not playing" and loses rating (more the longer it lasts).
  function activityOf(model, p, today) {
    if (model.cfg.statsSource === 'pdf') {   // from scorecards: full matches his main team played after his last appearance for it
      const xs = p.matches.filter(x => !x.m.lite && x.team); if (!xs.length) return { label: 'Unknown', adj: 0, missed: 0 };
      const cnt = new Map(); xs.slice(-10).forEach(x => cnt.set(x.team, (cnt.get(x.team) || 0) + 1));
      const team = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0], mine = xs.filter(x => x.team === team), last = new Date(mine[mine.length - 1].m.date);
      const missed = model.matches.filter(m => !m.lite && m._teams.includes(team) && new Date(m.date) > last).length;
      if (missed >= 10) return { label: 'Not playing', adj: -Math.min(12, 5 + Math.floor((missed - 10) / 10)), missed, team: team.name, last };
      return { label: missed ? `Missed ${missed} of ${team.name}'s matches` : 'Playing', adj: 0, missed, team: team.name, last };
    }
    const c = p.career, ap = c && (model.data.appearances || {})[c.id];
    if (!ap || !ap.length) return { label: 'Unknown', adj: 0, missed: 0 };
    const rows = ap.map(x => { const [d, f, a, b, t] = x.split('|'); return { d: pDate(d), a, b, t }; }).filter(x => x.d);
    const cnt = new Map(); rows.forEach(x => [x.a, x.b].forEach(t => cnt.set(t, (cnt.get(t) || 0) + 1)));
    const team = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const last = rows.filter(x => x.a === team || x.b === team).map(x => x.d).sort((a, b) => b - a)[0];
    const missed = (model.data.history || []).filter(h => (h.a === team || h.b === team) && /Completed/i.test(h.status || 'Completed')).filter(h => { const d = pDate(h.date); return d && d > last; }).length;
    const tInfo = teamInfo(team, model.cfg);
    if (missed >= 10) return { label: 'Not playing', adj: -Math.min(12, 5 + Math.floor((missed - 10) / 10)), missed, team: tInfo.name, last };
    return { label: missed ? `Missed ${missed} of ${tInfo.name}'s matches` : 'Playing', adj: 0, missed, team: tInfo.name, last };
  }
  function playerCards(model) {
    if (model._cards) return model._cards;
    const fmts = [...new Set([...model.players.values()].flatMap(p => Object.keys(p.fmt || {})))];
    const acc = new Map();
    fmts.forEach(fm => {
      const R = careerRankings(model, 'all', fm);
      const fw = FMT_CAT(fm) === 'International' ? 1 : 0.85;   // international innings count a little more
      R.bat.forEach(r => { const a = acc.get(r.p) || { bs: 0, bi: 0, ws: 0, wi: 0 }; a.bs += r.rating * r.inns * fw; a.bi += r.inns * fw; acc.set(r.p, a); });
      R.bowl.forEach(r => { const a = acc.get(r.p) || { bs: 0, bi: 0, ws: 0, wi: 0 }; a.ws += r.rating * r.inns * fw; a.wi += r.inns * fw; acc.set(r.p, a); });
    });
    // league runs per wicket, to put runs and wickets on one scale for the role
    let TR = 0, TW = 0; acc.forEach((a, p) => { const c = playerScopes(model, p).find(o => o.id === 'career'); if (c) { TR += c.s.r; TW += c.s.w; } });
    const rpw = TW ? TR / TW : 12;
    const rows = [];
    acc.forEach((a, p) => {
      const bat = a.bi ? a.bs / a.bi : 0, bowl = a.wi ? a.ws / a.wi : 0;
      const sc = playerScopes(model, p).find(o => o.id === 'career');
      const m = sc ? sc.s.m : 0;
      const share = sc && (sc.s.r + sc.s.w * rpw) > 0 ? sc.s.r / (sc.s.r + sc.s.w * rpw) : 0.5;
      const role = null;
      const skill = Math.max(bat, bowl) + 0.35 * Math.min(bat, bowl);
      rows.push({ p, bat: Math.round(bat), bowl: Math.round(bowl), role, share, m, skill, batInn: a.bi, bowlInn: a.wi });
    });
    const est = rows.filter(r => r.m >= 20);
    const pct = (arr, v) => arr.length ? arr.filter(x => x < v).length / arr.length : 0;
    // role: compare where the player ranks as a batter and as a bowler (rating percentiles among established players)
    const bats = est.map(r => r.bat), bowls = est.map(r => r.bowl);
    rows.forEach(r => {
      const bp = pct(bats, r.bat), wp = pct(bowls, r.bowl);
      r.batPct = bp; r.bowlPct = wp;
      r.role = (bp >= 0.6 && wp >= 0.6) ? 'All-rounder' : bp - wp > 0.15 ? 'Batter' : wp - bp > 0.15 ? 'Bowler' : 'All-rounder';
    });
    // Overall is rated against players in the same role (like positions in football ratings):
    // batters against batters, bowlers against bowlers, all-rounders against all-rounders.
    // Inside each role: Skill (the role's own ratings) + Impact (match awards) + Experience (matches).
    const W = { ...DEFAULT_WEIGHTS, ...(model.cfg.ratingWeights || {}) }, wsum = (W.skill + W.impact + W.exp) || 1;
    rows.forEach(r => {
      const cn = r.p.career ? careerNow(model, r.p) : null;
      r.potm = cn ? cn.potm : 0; r.pot = cn ? cn.pot : 0;
      r.impactRaw = r.m ? r.potm / r.m + 0.03 * r.pot : 0;
      r.batScore = r.bat > 0 ? Math.round(100 * r.batPct) : 0; r.bowlScore = r.bowl > 0 ? Math.round(100 * r.bowlPct) : 0;
      r.skillRaw = r.role === 'Batter' ? r.bat : r.role === 'Bowler' ? r.bowl : (r.bat + r.bowl) / 2;
    });
    ['Batter', 'Bowler', 'All-rounder'].forEach(role => {
      const peers = est.filter(r => r.role === role);
      const sk = peers.map(r => r.skillRaw), im = peers.map(r => r.impactRaw), ex = peers.map(r => r.m);
      const pr = (arr, v) => arr.length ? (arr.filter(x => x < v).length + 0.5 * arr.filter(x => x === v).length) / arr.length : 0;
      rows.filter(r => r.role === role).forEach(r => {
        r.skillScore = Math.round(100 * pr(sk, r.skillRaw)); r.impactScore = Math.round(100 * pr(im, r.impactRaw)); r.expScore = Math.round(100 * pr(ex, r.m));
        r.composite = (W.skill * r.skillScore + W.impact * r.impactScore + W.exp * r.expScore) / wsum;
      });
      const comps = peers.map(r => r.composite).sort((a, b) => a - b);
      rows.filter(r => r.role === role).forEach(r => {
        // rank inside the role, then scale: best in role = 99, middle about 72, last about 45
        const below = comps.filter(x => x < r.composite).length, eq = comps.filter(x => x === r.composite).length;
        r.rolePct = comps.length > 1 ? (below + (eq - 1) / 2) / (comps.length - 1) : 1;
      });
    });
    const mk = { ...DEFAULT_MARKET, ...(model.cfg.market || {}) };
    const today = model.data.updated ? new Date(model.data.updated) : new Date();
    rows.forEach(r => {
      let ovr = Math.round(45 + 54 * Math.max(0, Math.min(1, r.rolePct)));
      if (r.m < 20) ovr = Math.min(ovr, 60);           // not enough matches yet
      r.base = Math.max(40, Math.min(99, ovr));
      r.form = formOf(model, r); r.activity = activityOf(model, r.p, today);
      r.ovr = Math.max(40, Math.min(99, r.base + r.form.adj + r.activity.adj));
      r.provisional = r.m < 20;
      r.level = LEVELS.find(([t]) => r.ovr >= t)[1];
      const x = (r.ovr - 40) / 59;
      let price = mk.floor + (mk.top - mk.floor) * Math.pow(x, 2.6);
      if (r.role === 'All-rounder') price *= 1.1;
      r.price = Math.round(price * 20) / 20;           // nearest 0.05
    });
    rows.sort((a, b) => b.ovr - a.ovr || b.skill - a.skill).forEach((r, i) => r.rank = i + 1);
    const map = new Map(rows.map(r => [r.p, r]));
    model._cards = { rows, get: p => map.get(p), market: mk, weights: W };
    return model._cards;
  }

  // ---------- Impact Rating (0-100): seven parts weighted by role, shrunk towards 50 for small samples ----------
  // Built only from batting and bowling. Fielding is not tracked in this league and plays no part.
  // Batting and bowling contribution come from career ratings; the other five come from uploaded scorecards.
  const IMPACT_W = {
    Batter: { bat: 35, bowl: 5, sit: 10, stage: 10, opp: 10, pres: 15, win: 15 },
    Bowler: { bat: 5, bowl: 35, sit: 10, stage: 10, opp: 10, pres: 15, win: 15 },
    'All-rounder': { bat: 20, bowl: 20, sit: 10, stage: 10, opp: 10, pres: 15, win: 15 }
  };
  const IMPACT_PART = { bat: 'Batting contribution', bowl: 'Bowling contribution', sit: 'Match situation', stage: 'Tournament stage', opp: 'Opposition strength', pres: 'Pressure performance', win: 'Winning contribution' };
  const IMPACT_K = 15, PART_K = 5;
  // Admin can override per-role weights (config.impactWeights) and the small-sample pull (config.impactK)
  const impactW = model => { const c = (model.cfg && model.cfg.impactWeights) || {}; const o = {}; Object.keys(IMPACT_W).forEach(r => { o[r] = { ...IMPACT_W[r] }; Object.keys(c[r] || {}).forEach(k => { if (k in o[r]) o[r][k] = c[r][k]; }); }); return o; };
  const impactK = model => { const k = model.cfg && model.cfg.impactK; return k != null && k >= 0 ? +k : IMPACT_K; };
  // close match: tie / super over / no clear margin, won by 3 wickets or fewer, or by 10% of the winning total (at least 10 runs)
  const closeMatch = m => { const r = m.result || {}; if (r.type === 'wickets') return r.margin <= 3; if (r.type === 'runs') { const wi = m.innings.filter(i => m._winner && i._team === m._winner).reduce((a, i) => a + i.total, 0); return r.margin <= Math.max(10, 0.1 * wi); } return r.type === 'other' && !!m._winner; };
  // per-match contribution from a scorecard: share of the team's runs + share of the wickets the team's bowlers took
  function matchContrib(x) {
    const m = x.m, mine = m.innings.filter(i => i._team === x.team), theirs = m.innings.filter(i => i._team && i._team !== x.team);
    const teamRuns = mine.reduce((a, i) => a + i.total, 0), teamWk = theirs.reduce((a, i) => a + i.bowling.reduce((s, b) => s + (b.w || 0), 0), 0);
    const r = x.bat.reduce((a, { e }) => a + (e.r || 0), 0), b = x.bat.reduce((a, { e }) => a + (e.b || 0), 0);
    const w = x.bowl.reduce((a, { e }) => a + (e.w || 0), 0), balls = x.bowl.reduce((a, { e }) => a + (e.balls || 0), 0), rc = x.bowl.reduce((a, { e }) => a + (e.r || 0), 0);
    const c = (teamRuns ? r / teamRuns : 0) + (teamWk ? w / teamWk : 0);
    // match situation: scoring rate and economy against everyone else in the same match (conditions-adjusted)
    const allR = m.innings.reduce((a, i) => a + i.total, 0), allB = m.innings.reduce((a, i) => a + (i.balls || 0), 0), allW = m.innings.reduce((a, i) => a + i.bowling.reduce((s, q) => s + (q.w || 0), 0), 0);
    const rpb = allB ? allR / allB : null, wpb = allB ? allW / allB : null;
    let sit = null, sw = 0, sv = 0;
    if (rpb && b >= 6) { sv += Math.min(3, (r / b) / rpb) * b; sw += b; }
    if (rpb && balls >= 6) { const ec = rc / balls; sv += Math.min(3, (rpb / Math.max(ec, 0.2)) * 0.5 + (wpb ? Math.min(3, (w / balls) / wpb) : 0) * 0.5) * balls; sw += balls; }
    if (sw) sit = sv / sw;
    return { c, sit, played: b > 0 || balls > 0 || x.bat.length > 0 || x.bowl.length > 0 };
  }
  function impactRatings(model) {
    if (model._impact) return model._impact;
    const C = playerCards(model);
    // opposition strength: each team's share of matches won (5+ matches), otherwise treated as average
    const tw = new Map(); model.matches.forEach(m => m._teams.forEach(t => { const o = tw.get(t) || { p: 0, w: 0 }; o.p++; if (m._winner === t) o.w++; tw.set(t, o); }));
    const strength = t => { const o = tw.get(t); return o && o.p >= 5 ? o.w / o.p : 0.5; };
    const raw = new Map();
    C.rows.forEach(r => {
      const xs = r.p.matches.filter(x => !x.m.lite && x.m._teams.length === 2);
      const acc = { sit: [0, 0], stage: [0, 0], opp: [0, 0], pres: [0, 0], win: [0, 0] };
      xs.forEach(x => {
        const k = matchContrib(x); if (!k.played) return;
        const opp = x.m._teams.find(t => t !== x.team);
        if (k.sit != null) { acc.sit[0] += k.sit; acc.sit[1]++; }
        if (x.m._ko) { acc.stage[0] += k.c; acc.stage[1]++; }
        if (opp && strength(opp) >= 0.5) { acc.opp[0] += k.c; acc.opp[1]++; }
        if (closeMatch(x.m)) { acc.pres[0] += k.c; acc.pres[1]++; }
        acc.win[0] += x.m._winner && x.m._winner === x.team ? k.c : 0; acc.win[1]++;
      });
      const x = {}; Object.entries(acc).forEach(([k, [v, nn]]) => { x[k] = nn ? { v: v / nn, n: nn } : null; });
      raw.set(r.p, x);
    });
    // each part: percentile against established players (20+ matches, 5+ qualifying matches), then pulled towards 50 by its own sample
    const est = C.rows.filter(r => r.m >= 20);
    const pools = {}; ['sit', 'stage', 'opp', 'pres', 'win'].forEach(k => { pools[k] = est.map(r => raw.get(r.p)[k]).filter(z => z && z.n >= PART_K).map(z => z.v); });
    const pr = (key, z) => { const arr = pools[key]; if (!z || !arr.length) return null; const pc = 100 * (arr.filter(q => q < z.v).length + 0.5 * arr.filter(q => q === z.v).length) / arr.length; return Math.round(z.n / (z.n + PART_K) * pc + PART_K / (z.n + PART_K) * 50); };
    const out = new Map();
    C.rows.forEach(r => {
      const x = raw.get(r.p), parts = {};
      parts.bat = r.bat > 0 ? r.batScore : 0;
      parts.bowl = r.bowl > 0 ? r.bowlScore : 0;
      ['sit', 'stage', 'opp', 'pres', 'win'].forEach(k => parts[k] = pr(k, x[k]));
      const counts = {}; ['sit', 'stage', 'opp', 'pres', 'win'].forEach(k => counts[k] = x[k] ? x[k].n : 0);
      const IW = impactW(model), W = IW[r.role] || IW['All-rounder'];
      let s = 0, ws = 0; Object.keys(W).forEach(k => { if (parts[k] != null) { s += W[k] * parts[k]; ws += W[k]; } });
      const S0 = ws ? s / ws : 50, nM = r.m || 0;
      const K = impactK(model), score = Math.round(nM / (nM + K) * S0 + K / (nM + K) * 50);
      out.set(r.p, { score, raw: Math.round(S0), parts, counts, weights: W, n: nM, shrink: Math.round(100 * K / (nM + K)),
        allround: r.bat > 0 && r.bowl > 0 ? Math.round(Math.sqrt(r.batScore * r.bowlScore)) : 0 });
    });
    const sorted = [...out.entries()].sort((a, b) => b[1].score - a[1].score); sorted.forEach(([, v], i) => v.rank = i + 1);
    const ar = [...out.entries()].sort((a, b) => b[1].allround - a[1].allround); ar.forEach(([, v], i) => v.arRank = i + 1);
    model._impact = { get: p => out.get(p), parts: IMPACT_PART, k: impactK(model), weights: impactW(model) };
    return model._impact;
  }
  // ---------- profile detail from uploaded scorecards only (PDF data) ----------
  function scorecardProfile(model, p) {
    const xs = p.matches.filter(x => !x.m.lite).slice().sort((a, b) => (a.m.date || '').localeCompare(b.m.date || ''));
    const per = xs.map(x => {
      const bat = x.bat.map(({ e }) => e), bowl = x.bowl.map(({ e }) => e);
      return { m: x.m, team: x.team, potm: !!x.potm, batted: bat.length > 0, r: bat.reduce((a, e) => a + (e.r || 0), 0), b: bat.reduce((a, e) => a + (e.b || 0), 0), notOut: bat.length > 0 && bat.every(e => !e.out),
        bowled: bowl.length > 0, w: bowl.reduce((a, e) => a + (e.w || 0), 0), rc: bowl.reduce((a, e) => a + (e.r || 0), 0), balls: bowl.reduce((a, e) => a + (e.balls || 0), 0),
        won: x.m._winner ? x.m._winner === x.team : null };
    });
    const inns = xs.flatMap(x => x.bat.map(({ e }) => e)), spells = xs.flatMap(x => x.bowl.map(({ e }) => e));
    const buckets = [['0', r => r === 0], ['1-9', r => r >= 1 && r <= 9], ['10-24', r => r >= 10 && r <= 24], ['25-49', r => r >= 25 && r <= 49], ['50-99', r => r >= 50 && r <= 99], ['100+', r => r >= 100]];
    const dist = buckets.map(([l, t]) => ({ l, n: inns.filter(e => t(e.r || 0)).length }));
    const bt = inns.reduce((a, e) => { a.balls += e.b || 0; a.r += e.r || 0; a.f4 += e.f4 || 0; a.s6 += e.s6 || 0; return a; }, { balls: 0, r: 0, f4: 0, s6: 0 });
    const bw = spells.reduce((a, e) => { a.balls += e.balls || 0; a.dots += e.dots || 0; a.f4 += e.f4 || 0; a.s6 += e.s6 || 0; a.wd += e.wd || 0; a.nb += e.nb || 0; a.w += e.w || 0; a.r += e.r || 0; return a; }, { balls: 0, dots: 0, f4: 0, s6: 0, wd: 0, nb: 0, w: 0, r: 0 });
    const dotsKnown = spells.some(e => (e.dots || 0) > 0);
    return { per, dist, inns: inns.length, spells: spells.length, bat: bt, bowl: { ...bw, dotsKnown } };
  }

  // ---------- player intelligence: plain-language summary built only from verified numbers ----------
  // Every statement is a template filled from a number that is shown with it; percentiles compare with
  // established players (20+ matches) who have at least 20 innings in that discipline.
  const METRICS = [
    { k: 'avg', d: 'bat', l: 'batting average', f: r => r.bat.inn - r.bat.no > 0 ? r.bat.r / (r.bat.inn - r.bat.no) : null, fmt: v => v.toFixed(1), hi: true },
    { k: 'sr', d: 'bat', l: 'strike rate', f: r => r.bat.b ? r.bat.r / r.bat.b * 100 : null, fmt: v => v.toFixed(0), hi: true },
    { k: 'bdry', d: 'bat', l: 'runs from boundaries', f: r => r.bat.r ? (4 * (r.bat.f4 || 0) + 6 * (r.bat.s6 || 0)) / r.bat.r * 100 : null, fmt: v => v.toFixed(0) + '%', hi: true, neutral: true },
    { k: 'big', d: 'bat', l: '50+ scores', f: r => r.bat.inn ? ((r.bat.f50 || 0) + (r.bat.f100 || 0)) / r.bat.inn * 100 : null, fmt: v => v.toFixed(1) + '% of innings', hi: true },
    { k: 'duck', d: 'bat', l: 'ducks', f: r => r.bat.inn ? (r.bat.d || 0) / r.bat.inn * 100 : null, fmt: v => v.toFixed(0) + '% of innings', hi: false },
    { k: 'wpi', d: 'bowl', l: 'wickets per innings', f: r => r.bowl.inn ? r.bowl.w / r.bowl.inn : null, fmt: v => v.toFixed(2), hi: true },
    { k: 'econ', d: 'bowl', l: 'economy rate', f: r => r.bowl.balls ? r.bowl.r / (r.bowl.balls / 6) : null, fmt: v => v.toFixed(2), hi: false },
    { k: 'bsr', d: 'bowl', l: 'balls per wicket', f: r => r.bowl.w ? r.bowl.balls / r.bowl.w : null, fmt: v => v.toFixed(1), hi: false },
    { k: 'dot', d: 'bowl', l: 'dot-ball rate', f: r => r.bowl.balls && r.bowl.dots ? r.bowl.dots / r.bowl.balls * 100 : null, fmt: v => v.toFixed(0) + '%', hi: true },
    { k: 'w3', d: 'bowl', l: '3-wicket hauls', f: r => r.bowl.inn ? ((r.bowl.w3 || 0) + (r.bowl.w5 || 0)) / r.bowl.inn * 100 : null, fmt: v => v.toFixed(1) + '% of innings', hi: true },
    { k: 'potm', d: 'all', l: 'Player of the Match awards', f: r => r.m ? (r.potm || 0) / r.m * 100 : null, fmt: v => v.toFixed(1) + '% of matches', hi: true }
  ];
  function insightBase(model) {
    if (model._ins) return model._ins;
    const rows = careerAgg(model, {}), est = rows.filter(r => r.m >= 20);
    const pools = {};
    METRICS.forEach(M0 => {
      const ok = r => M0.d === 'bat' ? r.bat.inn >= 20 : M0.d === 'bowl' ? r.bowl.inn >= 20 : true;
      pools[M0.k] = est.filter(ok).map(r => M0.f(r)).filter(v => v != null && isFinite(v)).sort((a, b) => a - b);
    });
    model._ins = { rows: new Map(rows.map(r => [r.p, r])), pools };
    return model._ins;
  }
  const pctOf = (arr, v) => arr.length ? Math.round(100 * (arr.filter(x => x < v).length + 0.5 * arr.filter(x => x === v).length) / arr.length) : null;
  function playerInsights(model, p) {
    const B = insightBase(model), r = B.rows.get(p), C = playerCards(model).get(p);
    if (!r || !C) return null;
    const out = { facts: [], strengths: [], watch: [], notes: [], sample: r.m };
    const vals = METRICS.map(M0 => {
      const enough = M0.d === 'bat' ? r.bat.inn >= 10 : M0.d === 'bowl' ? r.bowl.inn >= 10 : r.m >= 10;
      const v = M0.f(r); if (v == null || !isFinite(v) || !enough) return null;
      const pc = pctOf(B.pools[M0.k], v); if (pc == null) return null;
      const good = M0.hi ? pc : 100 - pc;
      return { ...M0, v, pc, good, txt: M0.fmt(v) };
    }).filter(Boolean);
    const role = C.role, relevant = x => x.d === 'all' || (x.d === 'bat' ? role !== 'Bowler' : role !== 'Batter');
    vals.filter(x => relevant(x) && !x.neutral && x.good >= 80).sort((a, b) => b.good - a.good).slice(0, 4)
      .forEach(x => out.strengths.push({ t: `${x.l[0].toUpperCase() + x.l.slice(1)}: ${x.txt}`, why: `Top ${Math.max(1, 100 - x.good)}% of established players`, pc: x.good }));
    vals.filter(x => relevant(x) && !x.neutral && x.good <= 20).sort((a, b) => a.good - b.good).slice(0, 3)
      .forEach(x => out.watch.push({ t: `${x.l[0].toUpperCase() + x.l.slice(1)}: ${x.txt}`, why: `Bottom ${Math.max(1, x.good)}% of established players`, pc: x.good }));
    // style line from boundary share and strike rate
    const sr = vals.find(x => x.k === 'sr'), bd = vals.find(x => x.k === 'bdry'), ec = vals.find(x => x.k === 'econ'), wp = vals.find(x => x.k === 'wpi');
    // best format by rating (needs 10 innings in that format)
    const fmts = Object.keys(p.fmt || {}), best = { bat: null, bowl: null };
    fmts.forEach(fm => { const rk = careerRankings(model, 'all', fm);
      const b = rk.bat.find(x => x.p === p), w = rk.bowl.find(x => x.p === p);
      if (b && b.inns >= 10 && (!best.bat || b.rating > best.bat.rating)) best.bat = { fm, rating: b.rating, rank: b.rank, of: rk.bat.length, inns: b.inns };
      if (w && w.inns >= 10 && (!best.bowl || w.rating > best.bowl.rating)) best.bowl = { fm, rating: w.rating, rank: w.rank, of: rk.bowl.length, inns: w.inns }; });
    out.best = best;
    // summary paragraph
    const nm = p.name, s = [];
    const roleTxt = role === 'All-rounder' ? 'an all-rounder' : role === 'Batter' ? 'a batter' : 'a bowler';
    const roleRows = playerCards(model).rows.filter(x => x.role === role), rr = roleRows.filter(x => x.ovr > C.ovr).length + 1;
    s.push(`${nm} is ${roleTxt}, rated ${C.ovr} Overall (${C.level}), #${rr} of ${roleRows.length} ${role === 'All-rounder' ? 'all-rounders' : role.toLowerCase() + 's'}, across ${r.m} matches.`);
    if (role !== 'Bowler' && r.bat.inn >= 10) {
      const avg = vals.find(x => x.k === 'avg');
      let t = `With the bat he has ${r.bat.r.toLocaleString()} runs in ${r.bat.inn} innings${avg ? ` at an average of ${avg.txt}` : ''}${sr ? `, striking at ${sr.txt}` : ''}`;
      if (sr && bd) t += sr.pc >= 70 && bd.v >= 60 ? `; an attacking player who scores ${bd.txt} of his runs in boundaries` : sr.pc <= 30 && bd.v < 45 ? `; he builds innings rather than relying on boundaries (${bd.txt} of runs in fours and sixes)` : '';
      s.push(t + '.');
    }
    if (role !== 'Batter' && r.bowl.inn >= 10) {
      let t = `With the ball he has ${r.bowl.w} wickets in ${r.bowl.inn} innings${ec ? ` at an economy of ${ec.txt}` : ''}`;
      if (wp && ec) t += wp.good >= 70 && ec.good >= 70 ? ', taking wickets and keeping runs down' : wp.good >= 70 && ec.good < 40 ? '; a wicket-taker who can be expensive' : wp.good < 40 && ec.good >= 70 ? '; more of a run-saver than a wicket-taker' : '';
      s.push(t + '.');
    }
    const bf = role === 'Bowler' ? best.bowl : best.bat || best.bowl;
    if (bf && fmts.length > 1) s.push(`His strongest format is ${FMT_NAME(bf.fm)}, where he is ranked #${bf.rank} of ${bf.of} (${role === 'Bowler' || bf === best.bowl ? 'bowling' : 'batting'}, rating ${bf.rating}).`);
    if (r.potm) s.push(`He has ${r.potm} Player of the Match award${r.potm > 1 ? 's' : ''}${p.career && +p.career.pot ? ` and ${p.career.pot} Player of the Tournament` : ''}.`);
    out.summary = s;
    // recent trend: weekly ratings first, then form, then scorecards
    const H = (model.data.rankHistory || []).map(h => ({ d: h.d, v: h.r[p.key] })).filter(x => x.v);
    if (H.length >= 2) { const a = H[H.length - 2], b = H[H.length - 1], dv = b.v[0] - a.v[0], dr = a.v[1] - b.v[1];
      out.trend = { t: dv > 0 ? 'Rising' : dv < 0 ? 'Falling' : 'Steady', why: `Overall ${a.v[0]} → ${b.v[0]} and rank #${a.v[1]} → #${b.v[1]} since ${a.d}` + (dr ? '' : '') }; }
    else if (C.form && C.form.n) out.trend = { t: C.form.label, why: `Last ${C.form.n} matches against his career rate` };
    else {
      const per = scorecardProfile(model, p).per.filter(x => x.batted || x.bowled);
      if (per.length >= 12) { const a = per.slice(0, -6), b = per.slice(-6), ra = a.reduce((s1, x) => s1 + x.r, 0) / a.length, rb = b.reduce((s1, x) => s1 + x.r, 0) / b.length, wa = a.reduce((s1, x) => s1 + x.w, 0) / a.length, wb = b.reduce((s1, x) => s1 + x.w, 0) / b.length;
        const main = role === 'Bowler' ? [wb, wa, 'wickets'] : [rb, ra, 'runs'], ch = main[1] ? (main[0] - main[1]) / main[1] : 0;
        out.trend = { t: ch > 0.25 ? 'Rising' : ch < -0.25 ? 'Falling' : 'Steady', why: `Last 6 uploaded scorecards: ${main[0].toFixed(1)} ${main[2]} per match, against ${main[1].toFixed(1)} in his ${a.length} earlier ones` }; }
    }
    if (r.m < 20) out.notes.push(`Early career: only ${r.m} matches, so these numbers can change quickly and his Overall is capped at 60.`);
    if (!out.strengths.length) out.notes.push('No single number stands out yet against established players.');
    return out;
  }

  // ---------- data checks for Admin: scorecard sums, duplicates, missing data ----------
  const normName = s => String(s || '').toLowerCase().replace(/\blcl\b/g, '').replace(/[^a-z]/g, '');
  function lev(a, b) { if (Math.abs(a.length - b.length) > 3) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
  function dataChecks(model) {
    const full = model.matches.filter(m => !m.lite), out = { sums: [], dups: [], noResult: [], pdfOnly: [], stale: [], missing: [], setup: {} };
    const accepted = new Set(((model.cfg || {}).acceptedCards || {}).ids || []);   // the owner accepted these as STUMPS originals
    full.forEach(m => {
      if (accepted.has(m.id)) return;
      m.innings.forEach((i, k) => {
        const sum = i.batting.reduce((a, b) => a + (b.r || 0), 0) + (i.extras || 0);
        if (sum !== i.total) out.sums.push({ m, key: m.id + ':s' + k, t: `Innings ${k + 1} (${i.team}): batting ${sum - (i.extras || 0)} + extras ${i.extras || 0} = ${sum}, but total is ${i.total}` });
        const bb = i.bowling.reduce((a, b) => a + (b.balls || 0), 0);
        if (i.balls && bb !== i.balls) out.sums.push({ m, key: m.id + ':b' + k, t: `Innings ${k + 1} (${i.team}): bowlers bowled ${bb} balls, innings has ${i.balls}` });
      });
      if (!m.result || m.result.type === 'unknown') out.noResult.push({ m, key: m.id + ':r', t: `Result not read: "${m.resultText || 'blank'}"` });
    });
    const sig = m => m.teams.slice().sort().join('|') + '#' + m.innings.map(i => i.total).sort((a, b) => a - b).join(',');
    const by = new Map(); full.forEach(m => { const k = sig(m); (by.get(k) || by.set(k, []).get(k)).push(m); });
    by.forEach(list => { for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (Math.abs(new Date(list[i].date) - new Date(list[j].date)) <= 5 * 864e5) out.dups.push({ a: list[i], b: list[j], key: 'dup:' + [list[i].id, list[j].id].sort().join('|') }); });
    const careers = model.cfg.statsSource === 'pdf' ? [] : [...model.players.values()].filter(p => p.career);
    const notSame = new Set([...(model.cfg.notSame || []), ...(model.cfg.notSameAdmin || [])]), same2 = (a, b) => notSame.has([a.key, b.key].sort().join('|'));   // pairs players said are different people
    if (model.cfg.statsSource === 'pdf') { const ps = [...model.players.values()].filter(p => p.matches.length), seenP = new Set();
      ps.forEach(a => { const n = normName(a.name); if (n.length < 4) return; ps.forEach(b => { if (a === b || seenP.has(b.key + '|' + a.key) || same2(a, b)) return; const m2 = normName(b.name), d = lev(n, m2);
        if (d === 0 || (d === 1 && n.length >= 6) || ((m2.startsWith(n) || n.startsWith(m2)) && Math.min(n.length, m2.length) >= 5)) { seenP.add(a.key + '|' + b.key); const [x, y] = a.matches.length <= b.matches.length ? [a, b] : [b, a]; out.pdfOnly.push({ p: x, key: 'dup:' + x.key + '|' + y.key, n: x.matches.length, guess: y }); } }); }); }
    [...model.players.values()].filter(p => !p.career && p.matches.length).forEach(p => {
      const n = normName(p.name); const best = careers.map(c => ({ c, d: lev(n, normName(c.name)) })).sort((a, b) => a.d - b.d)[0];
      const cn = best ? normName(best.c.name) : '', close = best && n.length >= 4 && (best.d === 0 || (best.d === 1 && n.length >= 6) || ((cn.startsWith(n) || n.startsWith(cn)) && Math.min(n.length, cn.length) >= 5));
      out.pdfOnly.push({ p, key: 'pdf:' + p.key, n: p.matches.length, guess: close && !same2(p, best.c) ? best.c : null });
    });
    out.pdfOnly.sort((a, b) => (b.guess ? 1 : 0) - (a.guess ? 1 : 0) || b.n - a.n);
    const today = new Date().toISOString().slice(0, 10);
    (model.data.fixtures || []).forEach(f => { if (f.date < today) { const done = model.matches.some(m => Math.abs(new Date(m.date.slice(0, 10)) - new Date(f.date)) <= 864e5 && m.teams.includes(f.a) && m.teams.includes(f.b)); if (!done) out.stale.push({ f, key: 'fx:' + f.id }); } });
    model.tours.forEach(t => { const lite = t.matches.filter(m => m.lite).length; if (lite) out.missing.push({ t, lite, total: t.matches.length }); });
    out.missing.sort((a, b) => b.lite - a.lite);
    const cfg = model.cfg || {};
    out.setup.teamsNoLogo = [...model.teams.values()].filter(t => !(cfg.teams && cfg.teams[t.raw] && cfg.teams[t.raw].logo));
    out.setup.toursDefault = [...model.tours.values()].filter(t => !(cfg.tournaments && cfg.tournaments[t.raw] && Object.keys(cfg.tournaments[t.raw]).length));
    out.setup.playersNoPhoto = careers.filter(p => !(cfg.players && cfg.players[p.key] && cfg.players[p.key].photo));
    out.fullN = full.length; out.liteN = model.matches.length - full.length;
    return out;
  }

  // one weekly copy of the rankings: key -> [overall, overall rank, role rank, batting rating, bowling rating]
  function rankSnapshot(model, date) {
    const C = playerCards(model), r = {}, roleN = {};
    C.rows.forEach(x => { roleN[x.role] = (roleN[x.role] || 0) + 1; r[x.p.key] = [x.ovr, x.rank, roleN[x.role], x.bat, x.bowl]; });
    // every ranking table, compact: k = player keys, t[id] = ratings in the same order (0 = not in that table); rank is worked out from the ratings
    const FT = formTables(model).map(T => [T.key, formRank(model, T.key)]);
    const k = [...new Set([...C.rows.map(x => x.p.key), ...FT.flatMap(([, rk]) => [...rk.bat, ...rk.bowl].map(z => z.p.key))])], ki = new Map(k.map((x, i) => [x, i])), t = {};
    const put = (id, rows) => { const a = new Array(k.length).fill(0); rows.forEach(z => { const i = ki.get(z.p.key); if (i != null) a[i] = z.rating; }); t[id] = a; };
    const cb = combinedRankings(model); ['bat', 'bowl', 'ar'].forEach(k => put('all|' + k, cb[k]));
    FT.forEach(([key, rk]) => ['bat', 'bowl', 'ar'].forEach(k => rk[k].length && put(key + '|' + k, rk[k])));
    Object.keys(rankW(model).formats).forEach(fm => { const rk = careerRankings(model, 'all', fm); ['bat', 'bowl', 'ar'].forEach(k => rk[k].length && put(fm + '|' + k, rk[k])); });
    return { d: date, r, k, t };
  }
  // movement and rating history of one player in one table (id like "all|bat" or "T20|bowl")
  function tableHistory(model, id, p) {
    const H = model.data.rankHistory || [];
    return H.map(h => { if (!h.t || !h.t[id] || !h.k) return null; const i = h.k.indexOf(p.key), a = h.t[id]; if (i < 0 || !a[i]) return null;
      return { d: h.d, rating: a[i], rank: a.filter(v => v > a[i]).length + 1 }; }).filter(Boolean);
  }
  function rankMove(model, p) {
    const H = model.data.rankHistory || [], C = playerCards(model).get(p);
    if (!C || !H.length) return null;
    const pts = H.map(h => ({ d: h.d, v: h.r[p.key] })).filter(x => x.v);
    const prev = pts.length ? pts[pts.length - 1] : null;
    return { prev: prev ? prev.v[1] : null, prevDate: prev ? prev.d : null, move: prev ? prev.v[1] - C.rank : null, points: pts.map(x => ({ d: x.d, ovr: x.v[0], rank: x.v[1] })) };
  }

  function careerRecords(model, f) {
    const rows = careerAgg(model, f);
    const top = (fn, filt, k = 5) => rows.filter(filt || (() => true)).sort(fn).slice(0, k);
    return {
      mostRuns: top((a, b) => b.bat.r - a.bat.r, r => r.bat.r > 0),
      mostWkts: top((a, b) => b.bowl.w - a.bowl.w, r => r.bowl.w > 0),
      highestScore: top((a, b) => b.bat.hs - a.bat.hs || b.bat.hsNo - a.bat.hsNo, r => r.bat.hs >= 0),
      bestFigures: top((a, b) => b.bowl.bw - a.bowl.bw || a.bowl.br - b.bowl.br, r => r.bowl.bw > 0),
      bestAvg: top((a, b) => b.bat.avg - a.bat.avg, r => (r.bat.inn == null ? r.bat.r >= 500 : r.bat.inn >= 20) && r.bat.avg != null),
      bestSR: top((a, b) => b.bat.sr - a.bat.sr, r => r.bat.b >= 200 && r.bat.sr != null),
      mostSixes: top((a, b) => b.bat.s6 - a.bat.s6, r => r.bat.s6 > 0),
      mostFours: top((a, b) => b.bat.f4 - a.bat.f4, r => r.bat.f4 > 0),
      most100: top((a, b) => b.bat.f100 - a.bat.f100 || b.bat.f50 - a.bat.f50, r => r.bat.f100 > 0),
      most50: top((a, b) => b.bat.f50 - a.bat.f50, r => r.bat.f50 > 0),
      bestBowlAvg: top((a, b) => a.bowl.avg - b.bowl.avg, r => r.bowl.w >= 30 && r.bowl.avg != null && r.bowl.avg > 0),
      bestEcon: top((a, b) => a.bowl.econ - b.bowl.econ, r => r.bowl.balls >= 300 && r.bowl.econ != null),
      mostDots: top((a, b) => b.bowl.dots - a.bowl.dots, r => r.bowl.dots > 0),
      most5w: top((a, b) => b.bowl.w5 - a.bowl.w5, r => r.bowl.w5 > 0),
      mostMatches: top((a, b) => b.m - a.m, r => r.m != null),
      mostPotm: top((a, b) => b.potm - a.potm, r => r.potm > 0)
    };
  }

  // ---------- LEGACY: timelines, transfers, captaincy, team legacy, rivalries, dynasties, moments, record watch ----------
  // Everything below is derived from match records (uploaded scorecards; results-only matches count for team records).
  // Nothing is stored: it is recomputed from league data, so it grows with the league without limits.
  const HOF_TIERS = [{ k: 'immortal', t: 'Immortal', min: 97 }, { k: 'superlegend', t: 'Super Legend', min: 92 }, { k: 'legend', t: 'Legend', min: 85 }, { k: 'hof', t: 'Hall of Famer', min: 75 }];
  const HOF_MIN_MATCHES = 50;
  const mDate = m => String(m.date || '').slice(0, 10);
  const mYear = m => +mDate(m).slice(0, 4) || 0;
  // innings length by format, from the LCL Rule Book (ODI is 35 overs; LCL league matches are up to 10 overs)
  const MAX_BALLS = { T10: 60, T20: 120, ODI: 210, '100 Ball': 100, Club: 60 };
  function hofTier(score, n) { if (n < HOF_MIN_MATCHES) return null; return HOF_TIERS.find(x => score >= x.min) || null; }
  function legacy(model) {
    if (model._legacy) return model._legacy;
    const T = [...model.tours.values()].map(t => ({ t, ms: t.matches.slice().sort((a, b) => mDate(a) < mDate(b) ? -1 : 1) })).filter(o => o.ms.length);
    T.forEach(o => { o.start = mDate(o.ms[0]); o.end = mDate(o.ms[o.ms.length - 1]); o.year = +o.start.slice(0, 4); });
    T.sort((a, b) => a.start < b.start ? -1 : 1);
    const isFr = o => o.t.category === 'Domestic' || o.ms.every(m => m._teams.every(x => x.category === 'Domestic'));
    // final + runner-up per tournament (only when the tournament has a recorded champion and a final)
    T.forEach(o => { const f = o.ms.filter(m => m._final).pop(); o.final = f || null; o.champ = o.t._champ || null;
      o.runner = f && o.champ && f._winner === o.champ ? f._teams.find(x => x !== o.champ) || null : null; });
    // ---- team legacy ----
    const team = new Map(), TM = t => { let o = team.get(t); if (!o) team.set(t, o = { t, p: 0, w: 0, l: 0, tie: 0, nr: 0, titles: [], runnerUp: [], finals: 0, ko: 0, seasons: new Set(), first: null, last: null }); return o; };
    model.matches.forEach(m => { if (m._teams.length !== 2) return; m._teams.forEach(t => { const o = TM(t); o.p++; if (m._winner === t) o.w++; else if (m._winner) o.l++; else if (/tie|super over/i.test(m.resultText || '')) o.tie++; else o.nr++;
      if (m._final) o.finals++; if (m._ko) o.ko++; o.seasons.add(m._tour); const d = mDate(m); if (!o.first || d < o.first) o.first = d; if (!o.last || d > o.last) o.last = d; }); });
    T.forEach(o => { if (o.champ) TM(o.champ).titles.push(o); if (o.runner) TM(o.runner).runnerUp.push(o); });
    // ---- player season teams (franchise competitions) -> transfers and career teams ----
    const frT = T.filter(isFr);
    const seasonTeam = new Map(); // player -> [{o, team, n}]
    frT.forEach(o => { const per = new Map(); o.ms.forEach(m => { if (m.lite) return; }); });
    model.players.forEach(p => {
      const by = new Map(); p.matches.forEach(x => { if (!x.team || x.team.category !== 'Domestic') return; const tk = x.m._tour; if (!tk) return; const k = tk.key; let e = by.get(k); if (!e) by.set(k, e = { tour: tk, c: new Map() }); e.c.set(x.team, (e.c.get(x.team) || 0) + 1); });
      const arr = [...by.values()].map(e => { const best = [...e.c.entries()].sort((a, b) => b[1] - a[1])[0]; const o = T.find(z => z.t === e.tour); return o ? { o, team: best[0], n: best[1] } : null; }).filter(Boolean).filter(e => isFr(e.o)).sort((a, b) => a.o.start < b.o.start ? -1 : 1);
      if (arr.length) seasonTeam.set(p, arr);
    });
    const transfers = [];
    seasonTeam.forEach((arr, p) => { for (let i = 1; i < arr.length; i++) if (arr[i].team !== arr[i - 1].team && arr[i].o.t.competition === arr[i - 1].o.t.competition) transfers.push({ p, from: arr[i - 1].team, to: arr[i].team, o: arr[i].o, prev: arr[i - 1].o }); });
    transfers.sort((a, b) => a.o.start < b.o.start ? 1 : -1);
    const careerTeams = p => { const arr = seasonTeam.get(p) || []; const out = []; arr.forEach(e => { const last = out[out.length - 1]; if (last && last.team === e.team && last.comp === e.o.t.competition) { last.to = e.o.year; last.seasons++; last.m += e.n; } else out.push({ team: e.team, comp: e.o.t.competition, from: e.o.year, to: e.o.year, seasons: 1, m: e.n }); });
      const latest = frT.length ? frT[frT.length - 1] : null; if (out.length && latest && arr[arr.length - 1].o === latest) out[out.length - 1].current = true; return out; };
    // ---- captaincy ----
    const capt = new Map();
    model.players.forEach(p => { const xs = p.matches.filter(x => x.captain && x.m._teams.length === 2).sort((a, b) => mDate(a.m) < mDate(b.m) ? -1 : 1); if (!xs.length) return;
      const c = { p, n: xs.length, w: 0, l: 0, d: 0, finals: 0, titles: [], potm: 0, ws: 0, us: 0, first: xs[0].m, last: xs[xs.length - 1].m, teams: new Map() };
      let w = 0, u = 0;
      xs.forEach(x => { const m = x.m, won = m._winner === x.team, lost = m._winner && !won; if (won) c.w++; else if (lost) c.l++; else c.d++;
        if (m._final) { c.finals++; const o = T.find(z => z.final === m); if (won && o && o.champ === x.team) c.titles.push(o); }
        if (x.potm) c.potm++; c.teams.set(x.team, (c.teams.get(x.team) || 0) + 1);
        w = won ? w + 1 : 0; u = lost ? 0 : u + 1; c.ws = Math.max(c.ws, w); c.us = Math.max(c.us, u); });
      c.pct = c.w + c.l ? c.w / (c.w + c.l) : null;
      // rating: win share shrunk towards 50% by 10 matches, plus titles and finals
      c.score = Math.round(((c.w + 5) / (c.w + c.l + 10)) * 70 + Math.min(20, c.titles.length * 5) + Math.min(10, c.finals * 2));
      capt.set(p, c); });
    const captains = [...capt.values()].sort((a, b) => b.score - a.score || b.n - a.n);
    // ---- rivalries (same-category team pairs, 5+ meetings) ----
    const pairs = new Map();
    model.matches.forEach(m => { if (m._teams.length !== 2) return; const [a, b] = m._teams.slice().sort((x, y) => x.name < y.name ? -1 : 1); const k = a.name + '|' + b.name;
      let r = pairs.get(k); if (!r) pairs.set(k, r = { a, b, n: 0, aw: 0, bw: 0, finals: 0, ko: 0, close: 0, last: '', first: mDate(m) });
      r.n++; if (m._winner === a) r.aw++; else if (m._winner === b) r.bw++; if (m._final) r.finals++; if (m._ko) r.ko++; if (!m.lite && closeMatch(m)) r.close++; const d = mDate(m); if (d > r.last) r.last = d; if (d < r.first) r.first = d; });
    const maxN = Math.max(1, ...[...pairs.values()].map(r => r.n));
    const lastDate = model.matches.reduce((a, m) => mDate(m) > a ? mDate(m) : a, '');
    const daysBetween = (a, b) => (new Date(b) - new Date(a)) / 864e5;
    const rivalries = [...pairs.values()].filter(r => r.n >= 5).map(r => { const dec = r.aw + r.bw; const bal = dec ? 1 - Math.abs(r.aw - r.bw) / dec : 0;
      r.score = Math.round(30 * Math.sqrt(r.n / maxN) + 25 * Math.min(1, (r.finals * 2 + r.ko) / 6) + 25 * bal + 20 * Math.min(1, r.close / Math.max(1, r.n) * 3));
      r.active = daysBetween(r.last, lastDate) <= 365; return r; }).sort((a, b) => b.score - a.score);
    // ---- dynasties: best 3-edition window per team per competition ----
    const dyn = [];
    const comps = new Map(); T.filter(o => !o.t.series).forEach(o => { const c = o.t.competition; if (!comps.has(c)) comps.set(c, []); comps.get(c).push(o); });
    comps.forEach((eds, c) => { if (eds.length < 2) return; const teams = new Set(); eds.forEach(o => o.ms.forEach(m => m._teams.forEach(t => teams.add(t))));
      teams.forEach(t => { for (let i = 0; i < eds.length; i++) { const win = eds.slice(Math.max(0, i - 2), i + 1); let tt = 0, fi = 0, p = 0, w = 0, l = 0;
        win.forEach(o => { if (o.champ === t) tt++; if (o.final && o.final._teams.includes(t)) fi++; o.ms.forEach(m => { if (!m._teams.includes(t)) return; p++; if (m._winner === t) w++; else if (m._winner) l++; }); });
        if (!tt) continue; const pct = w + l ? w / (w + l) : 0;
        const score = Math.round(tt * 25 + fi * 8 + pct * 30 + win.length * 2);
        dyn.push({ t, c, from: win[0], to: win[win.length - 1], titles: tt, finals: fi, pct, p, score, active: i === eds.length - 1, eds: win.length }); } }); });
    // keep the best window per team+competition, then sort
    const bestDyn = new Map(); dyn.forEach(d => { const k = d.t.name + '|' + d.c; const b = bestDyn.get(k); if (!b || d.score > b.score) bestDyn.set(k, d); });
    const dynasties = [...bestDyn.values()].filter(d => d.titles >= 2 || d.score >= 60).sort((a, b) => b.score - a.score);
    const activeDyn = dyn.filter(d => d.active && d.titles >= 1).sort((a, b) => b.score - a.score);
    // ---- impact moments ----
    const moments = { tons: [], fivers: [], chases: [], defences: [], lastOver: [], superOver: [], finals: [] };
    model.matches.forEach(m => { if (m.lite || m._teams.length !== 2) return;
      m.innings.forEach(inn => { inn.batting.forEach(b => { if (b.r >= 100) moments.tons.push({ m, inn, b }); }); inn.bowling.forEach(w => { if (w.w >= 5) moments.fivers.push({ m, inn, w }); }); });
      const r = m.result || {}, two = m.innings.length === 2 ? m.innings : null;
      if (two && m._winner) { const [i1, i2] = two;
        if (r.type === 'wickets' && i2._team === m._winner) { moments.chases.push({ m, total: i2.total, inn: i2 }); const mx = MAX_BALLS[m.format]; if (mx && i2.balls >= mx - 6) moments.lastOver.push({ m, inn: i2 }); }
        if (r.type === 'runs' && i1._team === m._winner) moments.defences.push({ m, total: i1.total, inn: i1, margin: r.margin }); }
      if (/super over/i.test(m.resultText || '') && m._winner) moments.superOver.push({ m });
      if (m._final && m._winner) moments.finals.push({ m }); });
    moments.tons.sort((a, b) => b.b.r - a.b.r); moments.fivers.sort((a, b) => b.w.w - a.w.w || a.w.r - b.w.r);
    moments.chases.sort((a, b) => b.total - a.total); moments.defences.sort((a, b) => a.total - b.total);
    moments.lastOver.sort((a, b) => mDate(a.m) < mDate(b.m) ? 1 : -1); moments.superOver.sort((a, b) => mDate(a.m) < mDate(b.m) ? 1 : -1); moments.finals.sort((a, b) => mDate(a.m) < mDate(b.m) ? 1 : -1);
    model._legacy = { tours: T, frTours: frT, team, transfers, careerTeams, seasonTeam, capt, captains, rivalries, dynasties, activeDyn, moments, lastDate, isFr };
    return model._legacy;
  }
  // career timeline for one player, from his scorecards (chronological)
  function timeline(model, p) {
    const L = legacy(model), ev = [], xs = p.matches.filter(x => !x.m.lite).slice().sort((a, b) => mDate(a.m) < mDate(b.m) ? -1 : 1);
    if (!xs.length) return ev;
    const add = (k, x, t, extra) => ev.push({ k, m: x.m, d: mDate(x.m), t, extra });
    const once = new Set(), first = (k, x, t, extra) => { if (once.has(k)) return; once.add(k); add(k, x, t, extra); };
    let runs = 0, wk = 0, n = 0, potm = 0;
    const RSTEP = 1000, WSTEP = 100, MSTEP = 50;
    xs.forEach(x => { const m = x.m; n++;
      if (n === 1) add('debut', x, `Debut for ${x.team ? x.team.name : '?'}`);
      if (m._winner && m._winner === x.team) first('win', x, 'First win');
      x.bat.forEach(({ e }) => { const r0 = runs; runs += e.r || 0;
        if (e.r >= 100) first('f100', x, `First hundred: ${e.r}${e.out ? '' : '*'} off ${e.b}`); else if (e.r >= 50) first('f50', x, `First fifty: ${e.r}${e.out ? '' : '*'} off ${e.b}`);
        for (let k = Math.floor(r0 / RSTEP) + 1; k * RSTEP <= runs; k++) add('mr', x, `${(k * RSTEP).toLocaleString('en-US')} runs`); });
      x.bowl.forEach(({ e }) => { const w0 = wk; wk += e.w || 0;
        if (e.w >= 1) first('w1', x, `First wicket`); if (e.w >= 5) first('w5', x, `First five-wicket haul: ${e.w}/${e.r}`);
        for (let k = Math.floor(w0 / WSTEP) + 1; k * WSTEP <= wk; k++) add('mw', x, `${k * WSTEP} wickets`); });
      if (n % MSTEP === 0) add('mm', x, `${n} matches`);
      if (x.potm) { potm++; first('potm', x, 'First Player of the Match'); }
      if (x.captain) first('capt', x, `Captaincy debut (${x.team ? x.team.name : ''})`);
      if (m._final) first('final', x, 'First final');
      const o = L.tours.find(z => z.final === m); if (o && o.champ && o.champ === x.team && m._winner === x.team) add('title', x, `Champion: ${o.t.name}`);
    });
    const last = xs[xs.length - 1]; const days = (new Date(L.lastDate) - new Date(mDate(last.m))) / 864e5;
    if (days > 365) ev.push({ k: 'last', m: last.m, d: mDate(last.m), t: 'Last appearance so far' });
    return ev;
  }
  // ---------- INTERNATIONAL TEAM RANKINGS (LCL points system) ----------
  // Points per match = result base + margin x value. Values differ for series and tournaments in T10/T20/ODI;
  // Tests use one table. Losing margins are subtracted. Super Over: winner gets the Super Over base, loser 0.
  // Test draw/tie: both teams get the draw base. Rating = total points / matches played (all matches ever).
  const TEAM_PTS = {
    ODI: { win: 3, so: 3, loss: -1, series: { ww: 0.40, wr: 0.04, lw: 0.40, lr: 0.04 }, tour: { ww: 0.50, wr: 0.05, lw: 0.30, lr: 0.03 } },
    T20: { win: 2, so: 2, loss: -0.5, series: { ww: 0.50, wr: 0.05, lw: 0.50, lr: 0.05 }, tour: { ww: 0.60, wr: 0.06, lw: 0.40, lr: 0.04 } },
    T10: { win: 1, so: 1, loss: -0.25, series: { ww: 0.60, wr: 0.06, lw: 0.60, lr: 0.06 }, tour: { ww: 0.70, wr: 0.07, lw: 0.50, lr: 0.05 } },
    Test: { win: 6, draw: 2, loss: -2, innWin: 10, innLoss: -4, series: { ww: 0.40, wr: 0.04, lw: 0.40, lr: 0.04 }, tour: { ww: 0.40, wr: 0.04, lw: 0.40, lr: 0.04 } }
  };
  function teamMatchPoints(m, t) {
    const P = TEAM_PTS[m.format]; if (!P) return null;
    const r = m.result || {}, V = m._tour && m._tour.series ? P.series : P.tour, won = m._winner === t, lost = m._winner && !won;
    const mg = +r.margin || 0, round = v => Math.round(v * 100) / 100;
    if (r.superOver) return { pts: won ? P.so : 0, how: won ? 'Won Super Over' : 'Lost Super Over', res: won ? 'W' : 'L' };
    if (!m._winner) { if (m.format === 'Test' && (r.type === 'draw' || /draw|tie/i.test(m.resultText || ''))) return { pts: P.draw, how: 'Draw / tie', res: 'D' }; return null; }
    const inn = !!r.innings && m.format === 'Test';
    let base = won ? (inn ? P.innWin : P.win) : (inn ? P.innLoss : P.loss), extra = 0, how = '';
    if (r.type === 'runs' && mg) { extra = won ? mg * V.wr : -mg * V.lr; how = `${won ? 'Won' : 'Lost'} by ${inn ? 'an innings and ' : ''}${mg} runs`; }
    else if (r.type === 'wickets' && mg) { extra = won ? mg * V.ww : -mg * V.lw; how = `${won ? 'Won' : 'Lost'} by ${mg} wickets`; }
    else how = won ? 'Won (no margin recorded)' : 'Lost (no margin recorded)';
    return { pts: round(base + extra), base, extra: round(extra), how, res: won ? 'W' : 'L' };
  }
  // inactive teams keep their points and rating but are listed after every active team (owner's decision, Nov 2026)
  const TEAM_INACTIVE = ['Afghanistan'];
  const TEAM_RANK_FROM = '2022-10-01'; // rankings count international matches from 1 October 2022 (owner's decision)
  function teamRankings(model, asOf) {
    const out = {};
    ['T10', 'T20', 'ODI', 'Test'].forEach(f => {
      const rows = new Map();
      model.matches.filter(m => m.format === f && String(m.date) >= TEAM_RANK_FROM && (!asOf || String(m.date).slice(0, 10) <= asOf) && m._teams.length === 2 && m._teams.every(t => t.category === 'International')).sort((a, b) => String(a.date) < String(b.date) ? -1 : 1).forEach(m => {
        m._teams.forEach(t => { const x = teamMatchPoints(m, t); if (!x) return; let r = rows.get(t); if (!r) rows.set(t, r = { t, m: 0, w: 0, l: 0, d: 0, pts: 0, log: [] });
          r.m++; r.pts += x.pts; if (x.res === 'W') r.w++; else if (x.res === 'L') r.l++; else r.d++; r.log.push({ m, ...x, opp: m._teams.find(o => o !== t) }); });
      });
      out[f] = [...rows.values()].map(r => ({ ...r, pts: Math.round(r.pts * 100) / 100, rating: r.m ? r.pts / r.m : 0 })).map(r => ({ ...r, inactive: TEAM_INACTIVE.includes(r.t.name) })).sort((a, b) => (a.inactive - b.inactive) || b.rating - a.rating).map((r, i) => ({ ...r, rank: i + 1 }));
    });
    return out;
  }
  // ======================= MATCHUPS, DUCKS & STREAKS (scorecards only) =======================
  // Scorecards name the bowler for each dismissal but do not split a batter's runs or balls by bowler,
  // so matchups count dismissals and "meetings" (innings where the batter batted while the bowler bowled).
  const NO_CREDIT = /run out|retired|unknown|obstruct|absent/i;
  function pref(model, name) {
    const kk = model.canonKey ? model.canonKey(name) : keyOf(name || ''), p = model.players.get(kk) || null;
    return { key: kk, p, name: p ? p.name : name };
  }
  function chrono(model) {
    if (model._chrono) return model._chrono;
    const idx = new Map(); model.matches.forEach((m, i) => idx.set(m, i));
    return model._chrono = (a, b) => idx.get(a.m || a) - idx.get(b.m || b);
  }
  function matchups(model) {
    const pairs = new Map(), byBat = new Map(), byBowl = new Map();
    const pair = (bt, bw) => { const k = bw.key + '>' + bt.key; let o = pairs.get(k);
      if (!o) { pairs.set(k, o = { k, bat: bt, bowl: bw, n: 0, meet: 0, fmt: {}, list: [], last: null });
        (byBat.get(bt.key) || byBat.set(bt.key, []).get(bt.key)).push(o); (byBowl.get(bw.key) || byBowl.set(bw.key, []).get(bw.key)).push(o); }
      return o; };
    const F = (o, f) => o.fmt[f] || (o.fmt[f] = { n: 0, meet: 0 });
    model.matches.forEach(m => { if (m.lite) return; m.innings.forEach(inn => {
      const bowlers = new Map(); (inn.bowling || []).forEach(e => { if ((e.balls || 0) > 0 || e.w) { const r = pref(model, e.name); bowlers.set(r.key, r); } });
      (inn.batting || []).forEach(e => { if (e.placeholder || !((e.b || 0) > 0 || e.out)) return; const bt = pref(model, e.name);
        bowlers.forEach(bw => { if (bw.key === bt.key) return; const o = pair(bt, bw); o.meet++; F(o, m.format).meet++; o.batTeam = inn._team; o.bowlTeam = inn._opp; });
        if (e.out && e.bowler && !NO_CREDIT.test(e.kind || '')) { const bw = pref(model, e.bowler); if (bw.key === bt.key) return;
          const o = pair(bt, bw); if (!bowlers.has(bw.key)) { o.meet++; F(o, m.format).meet++; }
          o.n++; F(o, m.format).n++; o.list.push({ m, r: e.r || 0, b: e.b || 0, kind: e.kind }); o.last = m; }
      }); }); });
    const all = [...pairs.values()];
    const maxMeet = all.reduce((a, o) => Math.max(a, o.meet), 0);
    const minMeet = Math.max(5, Math.ceil(0.2 * maxMeet));
    all.forEach(o => o.rate = o.meet ? o.n / o.meet : 0);
    const sortN = (a, b) => b.n - a.n || a.meet - b.meet;
    return { all, minMeet,
      victims: key => (byBowl.get(key) || []).filter(o => o.n).sort(sortN),
      nemesis: key => (byBat.get(key) || []).filter(o => o.n).sort(sortN),
      faced: key => (byBat.get(key) || []).slice().sort((a, b) => b.meet - a.meet),
      bowledAt: key => (byBowl.get(key) || []).slice().sort((a, b) => b.meet - a.meet),
      get: (batKey, bowlKey) => pairs.get(bowlKey + '>' + batKey) || null,
      mostDismissals: (fmt) => all.map(o => fmt ? { ...o, n: (o.fmt[fmt] || {}).n || 0, meet: (o.fmt[fmt] || {}).meet || 0 } : o).filter(o => o.n).sort(sortN),
      // dominance: dismissal rate with enough meetings (minimum scales with the data: 20% of the most-met pair, at least 5)
      dominant: () => all.filter(o => o.meet >= minMeet && o.n).sort((a, b) => b.rate - a.rate || b.n - a.n),
      // biggest rivalries: most meetings, then dismissals
      rivalries: (fmt) => all.map(o => fmt ? { ...o, n: (o.fmt[fmt] || {}).n || 0, meet: (o.fmt[fmt] || {}).meet || 0 } : o).filter(o => o.meet).sort((a, b) => b.meet - a.meet || b.n - a.n) };
  }

  // ducks: out for 0 (any balls); golden duck: out for 0 off the first ball faced (b === 1). Every golden duck is also a duck.
  function ducks(model) {
    const car = new Map(), season = new Map(), tour = new Map(), list = [], all = [];
    const bump = (map, k, extra, d, g) => { let o = map.get(k); if (!o) map.set(k, o = { ...extra, inns: 0, d: 0, g: 0 }); o.inns++; o.d += d; o.g += g; };
    model.matches.forEach(m => { if (m.lite) return; const yr = (m.date || '').slice(0, 4);
      m.innings.forEach(inn => (inn.batting || []).forEach(e => { if (e.placeholder || !((e.b || 0) > 0 || e.out)) return;
        const r = pref(model, e.name), d = e.out && (e.r || 0) === 0 ? 1 : 0, g = d && e.b === 1 ? 1 : 0;
        const s1 = e.out && (e.r || 0) >= 1 && (e.r || 0) <= 9 ? 1 : 0;   // out for a single-digit score (1–9)
        all.push({ ref: r, m, d, g, s1, r: e.r || 0, b: e.b || 0, team: inn._team, opp: inn._opp, bowler: e.bowler, kind: e.kind });
        bump(car, r.key, { ref: r }, d, g); bump(season, r.key + '|' + yr, { ref: r, year: yr }, d, g); if (m._tour) bump(tour, r.key + '|' + m._tour.key, { ref: r, tour: m._tour }, d, g);
        if (d) list.push({ ref: r, m, team: inn._team, opp: inn._opp, golden: !!g, b: e.b || 0, bowler: e.bowler, kind: e.kind }); })); });
    const top = (map, f) => [...map.values()].filter(o => o[f]).sort((a, b) => b[f] - a[f] || a.inns - b.inns);
    return { career: k => car.get(k) || { inns: 0, d: 0, g: 0 }, list, all,
      seasonsOf: k => [...season.values()].filter(o => o.ref.key === k && o.d).sort((a, b) => a.year < b.year ? 1 : -1),
      toursOf: k => [...tour.values()].filter(o => o.ref.key === k && o.d),
      mostDucks: () => top(car, 'd'), mostGolden: () => top(car, 'g'),
      seasonDucks: () => top(season, 'd'), seasonGolden: () => top(season, 'g'),
      tourDucks: () => top(tour, 'd'), tourGolden: () => top(tour, 'g') };
  }

  // generic run finder over a chronological sequence of {ok: true|false|null, m}; null = skipped (does not count or break)
  function runsOf(seq) {
    const runs = []; let cur = null;
    seq.forEach(s => { if (s.ok == null) return; if (s.ok) { if (!cur) runs.push(cur = { len: 0, from: s.m, to: s.m, items: [] }); cur.len++; cur.to = s.m; cur.items.push(s); } else { if (cur) { cur.brokenBy = s.m; cur.brokenItem = s; } cur = null; } });
    if (cur) cur.open = true;
    return runs;
  }
  const PSTREAKS = [
    // [key, label, group, kind, test]
    ['b30', '30+ scores', 'Batting', 'inn', e => e.r >= 30], ['b50', '50+ scores', 'Batting', 'inn', e => e.r >= 50], ['b100', '100+ scores', 'Batting', 'inn', e => e.r >= 100],
    ['b150', '150+ scores', 'Batting', 'inn', e => e.r >= 150], ['b200', '200+ scores', 'Batting', 'inn', e => e.r >= 200],
    ['w1', 'Matches with a wicket', 'Bowling', 'bowl', w => w >= 1], ['w2', 'Matches with 2+ wickets', 'Bowling', 'bowl', w => w >= 2],
    ['w3', 'Matches with 3+ wickets', 'Bowling', 'bowl', w => w >= 3], ['w5', 'Matches with 5+ wickets', 'Bowling', 'bowl', w => w >= 5],
    ['duck', 'Ducks', 'Unwanted', 'inn', e => e.out && e.r === 0], ['gduck', 'Golden ducks', 'Unwanted', 'inn', e => e.out && e.r === 0 && e.b === 1],
    ['single', 'Single-figure dismissals', 'Unwanted', 'inn', e => e.out && e.r < 10], ['w0', 'Matches bowled without a wicket', 'Unwanted', 'bowl', w => w === 0],
    ['potm', 'Player of the Match awards', 'Achievement', 'match', x => !!x.potm],
    ['win', 'Match wins', 'Achievement', 'res', x => x.m._winner ? x.m._winner === x.team : null],
    ['final', 'Final wins', 'Achievement', 'final', x => x.m._winner ? x.m._winner === x.team : null]];
  function playerStreaks(model, fmt) {
    const cmp = chrono(model), out = new Map(), lastDate = model.matches.reduce((a, m) => !m.lite && m.date > a ? m.date : a, '');
    model.players.forEach(p => {
      const xs = p.matches.filter(x => !x.m.lite && (!fmt || x.m.format === fmt)).sort(cmp); if (!xs.length) return;
      const inns = [], bowl = [], match = [], res = [], fin = [];
      xs.forEach(x => {
        x.bat.forEach(({ e }) => { if (!e.placeholder && ((e.b || 0) > 0 || e.out)) inns.push({ m: x.m, t: x.team, e: { r: e.r || 0, b: e.b || 0, out: !!e.out } }); });
        const spell = x.bowl.filter(({ e }) => (e.balls || 0) > 0); if (spell.length) bowl.push({ m: x.m, t: x.team, w: spell.reduce((a, { e }) => a + (e.w || 0), 0) });
        match.push({ m: x.m, x }); if (x.team && x.m._teams.length === 2) { res.push({ m: x.m, x }); if (x.m._final) fin.push({ m: x.m, x }); } });
      const R = {};
      PSTREAKS.forEach(([k, , , kind, f]) => {
        const src = kind === 'inn' ? inns.map(s => ({ m: s.m, t: s.t, ok: f(s.e), v: s.e.r, out: s.e.out })) : kind === 'bowl' ? bowl.map(s => ({ m: s.m, t: s.t, ok: f(s.w), v: s.w }))
          : kind === 'match' ? match.map(s => ({ m: s.m, t: s.x.team, ok: f(s.x) })) : kind === 'res' ? res.map(s => ({ m: s.m, t: s.x.team, ok: f(s.x) })) : fin.map(s => ({ m: s.m, t: s.x.team, ok: f(s.x) }));
        const runs = runsOf(src); if (!runs.length) return;
        const best = runs.reduce((a, r) => r.len > a.len || (r.len === a.len && r.open) ? r : a, runs[0]);
        const cur = runs[runs.length - 1].open ? runs[runs.length - 1] : null;
        R[k] = { best, cur, runs };
      });
      out.set(p, R);
    });
    const board = (k, mode) => { const rows = [];
      out.forEach((R, p) => { const s = R[k]; if (!s) return;
        if (mode === 'best') { if (s.best.len >= 2) rows.push({ p, ...s.best }); }
        else if (mode === 'active') { if (s.cur && s.cur.len >= 2) rows.push({ p, ...s.cur }); }
        else if (mode === 'broken') s.runs.forEach(r => { if (!r.open && r.len >= 2 && r.brokenBy) rows.push({ p, ...r }); }); });
      if (mode === 'broken') return rows.sort((a, b) => (b.brokenBy.date || '').localeCompare(a.brokenBy.date || '') || b.len - a.len);
      return rows.sort((a, b) => b.len - a.len || (b.to.date || '').localeCompare(a.to.date || ''));
    };
    return { defs: PSTREAKS.map(([k, label, group, kind]) => ({ k, label, group, unit: kind === 'inn' ? 'innings' : kind === 'final' ? 'finals' : 'matches' })), get: p => out.get(p) || {}, board, lastDate };
  }

  // team streaks for one scope: 'all', a format code, or 'c:<competition>'
  function teamStreaks(model, scope) {
    const L = legacy(model), cmp = chrono(model);
    const inScope = m => !scope || scope === 'all' ? true : scope.startsWith('c:') ? (m._tour && (m._tour.competition || m._tour.name)) === scope.slice(2) : m.format === scope;
    const ms = model.matches.filter(m => m._teams.length === 2 && inScope(m)).sort(cmp);
    const by = new Map(); const row = t => by.get(t) || by.set(t, { t, seq: [] }).get(t);
    ms.forEach(m => { const nr = !m.result || m.result.type === 'nr' || m.result.type === 'other' && !m._winner;
      m._teams.forEach(t => row(t).seq.push({ m, res: nr ? 'N' : m._winner === t ? 'W' : m._winner ? 'L' : 'D' })); });
    const tours = L.tours.filter(o => o.t.matches.some(inScope)).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
    by.forEach(r => {
      const win = runsOf(r.seq.map(s => ({ m: s.m, ok: s.res === 'N' ? null : s.res === 'W' })));
      const unb = runsOf(r.seq.map(s => ({ m: s.m, ok: s.res === 'N' ? null : s.res !== 'L' })));
      const pick = runs => ({ best: runs.reduce((a, x) => !a || x.len > a.len ? x : a, null), cur: runs.length && runs[runs.length - 1].open ? runs[runs.length - 1] : null });
      const lose = runsOf(r.seq.map(s => ({ m: s.m, ok: s.res === 'N' ? null : s.res === 'L' })));
      r.win = pick(win); r.unb = pick(unb); r.lose = pick(lose); r.winRuns = win; r.loseRuns = lose;
      r.p = r.seq.length; r.w = r.seq.filter(s => s.res === 'W').length;
      // finals: tournaments the team took part in, in order
      const mine = tours.filter(o => o.t.matches.some(m => m._teams.includes(r.t)) && o.champ);
      const fm = o => o.final && o.final._teams && o.final._teams.includes(r.t);
      r.fReach = pick(runsOf(mine.map(o => ({ m: o.final || o.t.matches[o.t.matches.length - 1], o, ok: !!fm(o) }))));
      r.fWin = pick(runsOf(mine.filter(fm).map(o => ({ m: o.final, o, ok: o.champ === r.t }))));
      r.titles = pick(runsOf(mine.map(o => ({ m: o.final || o.t.matches[o.t.matches.length - 1], o, ok: o.champ === r.t }))));
      r.finals = mine.filter(fm).length; r.won = mine.filter(o => o.champ === r.t).length; r.eds = mine.length;
    });
    const scopes = [['all', 'Overall'], ...['Test', 'ODI', 'T20', 'T10', '100 Ball', 'Club'].filter(f => model.matches.some(m => m.format === f)).map(f => [f, FMT_NAME(f)]),
      ...[...new Set(model.matches.filter(m => m._tour).map(m => m._tour.competition || m._tour.name))].filter(c => L.tours.filter(o => (o.t.competition || o.t.name) === c).length > 1).sort().map(c => ['c:' + c, c])];
    return { rows: [...by.values()], scopes };
  }

  // format-wise / competition-wise head-to-head between two teams
  function headToHead(model, aName, bName, scope) {
    const inScope = m => !scope || scope === 'all' ? true : scope.startsWith('c:') ? (m._tour && (m._tour.competition || m._tour.name)) === scope.slice(2) : m.format === scope;
    const ms = model.matches.filter(m => m._teams.length === 2 && m._teams.some(t => t.name === aName) && m._teams.some(t => t.name === bName) && inScope(m)).sort(chrono(model));
    const side = n => ({ name: n, w: 0, hi: null, chase: null, byRuns: null, byWkts: null });
    const S = { [aName]: side(aName), [bName]: side(bName) }, res = { A: aName, B: bName, played: ms.length, ties: 0, draws: 0, nr: 0, full: 0, ms, sides: S };
    const bat = new Map(), bowl = new Map(), potm = new Map();
    ms.forEach(m => {
      const rt = m.result && m.result.type;
      if (m._winner) { const w = S[m._winner.name]; w.w++;
        const mg = m.result && m.result.margin; if (rt === 'runs' && mg != null && (!w.byRuns || mg > w.byRuns.v)) w.byRuns = { v: mg, m }; if (rt === 'wickets' && mg != null && (!w.byWkts || mg > w.byWkts.v)) w.byWkts = { v: mg, m };
        // successful chase: winning side batted last
        const last = m.innings[m.innings.length - 1]; if (last && last._team === m._winner && rt === 'wickets' && (!w.chase || last.total > w.chase.total)) w.chase = { total: last.total, wkts: last.wkts, m }; }
      else if (rt === 'tie') res.ties++; else if (rt === 'draw') res.draws++; else res.nr++;
      m.innings.forEach(i => { const s = S[i._team && i._team.name]; if (s && (!s.hi || i.total > s.hi.total)) s.hi = { total: i.total, wkts: i.wkts, m }; });
      if (m.lite) return; res.full++;
      m.innings.forEach(i => { const tn = i._team && i._team.name, on = i._opp && i._opp.name;
        (i.batting || []).forEach(e => { if (e.placeholder || !((e.b || 0) > 0 || e.out)) return; const r = pref(model, e.name), k = r.key + '|' + tn;
          const o = bat.get(k) || bat.set(k, { ref: r, team: tn, inns: 0, r: 0, b: 0, outs: 0, f50: 0, f100: 0 }).get(k); o.inns++; o.r += e.r || 0; o.b += e.b || 0; if (e.out) o.outs++; if ((e.r || 0) >= 100) o.f100++; else if ((e.r || 0) >= 50) o.f50++; });
        (i.bowling || []).forEach(e => { if (!on) return; const r = pref(model, e.name), k = r.key + '|' + on;
          const o = bowl.get(k) || bowl.set(k, { ref: r, team: on, w: 0, r: 0, balls: 0 }).get(k); o.w += e.w || 0; o.r += e.r || 0; o.balls += e.balls || 0; }); });
      if (m.potm) { const r = pref(model, m.potm), k = r.key; const o = potm.get(k) || potm.set(k, { ref: r, n: 0 }).get(k); o.n++; }
    });
    res.bat = [...bat.values()].sort((x, y) => y.r - x.r); res.bowl = [...bowl.values()].sort((x, y) => y.w - x.w || x.r - y.r); res.potm = [...potm.values()].sort((x, y) => y.n - x.n);
    return res;
  }

  // ---------- threat index & key battles for a fixture ----------
  // Squad = players who appeared for the team in its latest scorecards (the team's last 10 scorecard matches).
  const THREAT_W = { form: 30, opp: 25, fmt: 20, clutch: 10, matchup: 15 };
  function squadOf(model, teamName, n = 10) {
    const ms = model.matches.filter(m => !m.lite && m._teams.some(t => t.name === teamName)).slice(-n), seen = new Map();
    ms.forEach(m => m.innings.forEach(i => { const own = i._team && i._team.name === teamName;
      (own ? i.batting : []).forEach(e => { if (!e.placeholder) { const r = pref(model, e.name); seen.set(r.key, r); } });
      (!own && i._opp && i._opp.name === teamName ? i.bowling : []).forEach(e => { const r = pref(model, e.name); seen.set(r.key, r); }); }));
    return [...seen.values()].filter(r => r.p);
  }
  function threatIndex(model, aRaw, bRaw, fmt) {
    const tn = r => teamInfo(r, model.cfg).name, A = tn(aRaw), B = tn(bRaw), MU = matchups(model), I = impactRatings(model), cmp = chrono(model);
    const sq = { [A]: squadOf(model, A), [B]: squadOf(model, B) };
    const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
    const rows = [];
    [A, B].forEach(side => { const opp = side === A ? B : A, oppKeys = new Set(sq[opp].map(r => r.key));
      sq[side].forEach(r => { const p = r.p, xs = p.matches.filter(x => !x.m.lite).sort(cmp); if (!xs.length) return;
        const pts = xs.map(x => mvpPoints(x)), all = mean(pts);
        const rec = xs.slice(-10), recPts = rec.map(x => mvpPoints(x)), wsum = recPts.reduce((a, v, i) => a + v * (i + 1), 0) / ((recPts.length * (recPts.length + 1)) / 2);
        const vs = xs.filter(x => x.m._teams.some(t => t.name === opp) && x.team && x.team.name !== opp), vsP = vs.map(x => mvpPoints(x));
        const fx = fmt ? xs.filter(x => x.m.format === fmt) : xs, fxP = fx.map(x => mvpPoints(x));
        const shrink = (arr, k) => (arr.reduce((a, v) => a + v, 0) + k * all) / (arr.length + k);
        let got = 0, lost = 0, meet = 0;
        MU.victims(r.key).forEach(o => { if (oppKeys.has(o.bat.key)) { got += o.n; meet += o.meet; } });
        MU.nemesis(r.key).forEach(o => { if (oppKeys.has(o.bowl.key)) { lost += o.n; meet += o.meet; } });
        const imp = I.get(p);
        // opposition record (batting and bowling) against this opponent, scorecards only
        const ob = { inns: 0, r: 0, outs: 0, f50: 0, f100: 0, w: 0, wr: 0, balls: 0, m: vs.length, hs: 0, bb: null };
        vs.forEach(x => { x.bat.forEach(({ e }) => { if ((e.b || 0) > 0 || e.out) { ob.inns++; ob.r += e.r || 0; if (e.out) ob.outs++; if (e.r >= 100) ob.f100++; else if (e.r >= 50) ob.f50++; ob.hs = Math.max(ob.hs, e.r || 0); } });
          const w = x.bowl.reduce((a, { e }) => a + (e.w || 0), 0), rr = x.bowl.reduce((a, { e }) => a + (e.r || 0), 0); ob.w += w; ob.wr += rr; ob.balls += x.bowl.reduce((a, { e }) => a + (e.balls || 0), 0); if (!ob.bb || w > ob.bb.w || (w === ob.bb.w && rr < ob.bb.r)) ob.bb = { w, r: rr }; });
        rows.push({ side, opp, ref: r, p, n: xs.length, raw: { form: wsum, opp: shrink(vsP, 5), fmt: shrink(fxP, 5), clutch: imp && imp.parts.pres != null ? imp.parts.pres : null, matchup: (got - lost + 0) / (meet + 4) },
          vsN: vs.length, fmtN: fx.length, recN: rec.length, got, lost, meet, ob, role: (() => { const b = xs.reduce((a, x) => a + x.bat.length, 0), w = xs.reduce((a, x) => a + x.bowl.length, 0); return w > 1.5 * b ? 'Bowler' : b > 2 * w ? 'Batter' : 'All-rounder'; })() });
      }); });
    // percentiles within the two squads
    const pct = (k) => { const v = rows.map(r => r.raw[k]).filter(x => x != null); rows.forEach(r => { const z = r.raw[k]; r.f = r.f || {}; r.f[k] = z == null ? 50 : Math.round(100 * (v.filter(q => q < z).length + 0.5 * v.filter(q => q === z).length) / v.length); }); };
    Object.keys(THREAT_W).forEach(pct);
    // small samples are pulled toward 50 (K = 10 scorecard matches), so a short career can't top the list on a few good games
    rows.forEach(r => { const tot = Object.keys(THREAT_W).reduce((a, k) => a + THREAT_W[k] * r.f[k], 0) / 100; r.rawScore = Math.round(tot); r.score = Math.round(50 + (tot - 50) * r.n / (r.n + 10)); });
    const by = side => rows.filter(r => r.side === side).sort((a, b) => b.score - a.score);
    // most threatened by: opposition squad player with most dismissals of him (as a batter); for bowlers, favourite victim in the opposition squad
    const enrich = r => { const opp = new Set(sq[r.opp].map(x => x.key));
      const nem = MU.nemesis(r.ref.key).filter(o => opp.has(o.bowl.key))[0] || null;
      const vic = MU.victims(r.ref.key).filter(o => opp.has(o.bat.key))[0] || null;
      return { ...r, nem, vic }; };
    const top = { [A]: by(A).map(enrich), [B]: by(B).map(enrich) };
    // key battles: for each side's top threats, the strongest pairing with the opposition (most dismissals, then most meetings)
    const battles = []; const seen = new Set();
    [A, B].forEach(side => top[side].slice(0, 3).forEach(r => { [r.nem, r.vic].filter(Boolean).forEach(o => { if (seen.has(o.k) || o.n < 1) return; seen.add(o.k); battles.push(o); }); }));
    battles.sort((x, y) => y.n - x.n || y.meet - x.meet);
    return { A, B, fmt, weights: THREAT_W, squads: sq, top, battles };
  }

  // ======================= NAMED BILATERAL SERIES TROPHIES =======================
  // Every tournament played only between the same two international teams is one edition of that pair's trophy.
  // Each format in an edition has its own winner: more wins wins it; equal wins is a drawn series.
  // Real-world trophy names where one exists; otherwise a pairing of the two countries' national emblems (rename in settings: config.seriesTrophies).
  const SERIES_NAMES = {
    'Australia|England': 'The Ashes', 'Australia|India': 'Border–Gavaskar Trophy', 'England|India': 'Anderson–Tendulkar Trophy',
    'India|South Africa': 'Freedom Trophy', 'England|South Africa': "Basil D'Oliveira Trophy", 'Australia|New Zealand': 'Trans-Tasman Trophy',
    'England|New Zealand': 'Crowe–Thorpe Trophy', 'Australia|Sri Lanka': 'Warne–Muralitharan Trophy',
    'Australia|South Africa': 'Wattle–Protea Trophy', 'New Zealand|South Africa': 'Fern–Protea Trophy', 'India|New Zealand': 'Lotus–Fern Trophy',
    'India|Sri Lanka': 'Lotus–Lion Trophy', 'India|Ireland': 'Lotus–Shamrock Trophy', 'England|Ireland': 'Rose–Shamrock Trophy',
    'Australia|Ireland': 'Wattle–Shamrock Trophy', 'Ireland|New Zealand': 'Fern–Shamrock Trophy', 'Ireland|South Africa': 'Protea–Shamrock Trophy',
    'Ireland|Sri Lanka': 'Lion–Shamrock Trophy', 'New Zealand|Sri Lanka': 'Fern–Lion Trophy', 'South Africa|Sri Lanka': 'Protea–Lion Trophy',
    'England|Sri Lanka': 'Rose–Lion Trophy', 'Afghanistan|Australia': 'Tulip–Wattle Trophy', 'Afghanistan|Sri Lanka': 'Tulip–Lion Trophy',
    'Afghanistan|India': 'Tulip–Lotus Trophy', 'Afghanistan|England': 'Tulip–Rose Trophy', 'Afghanistan|New Zealand': 'Tulip–Fern Trophy',
    'Afghanistan|South Africa': 'Tulip–Protea Trophy', 'Afghanistan|Ireland': 'Tulip–Shamrock Trophy' };
  const FMT_ORDER = ['Test', 'ODI', 'T20', 'T10', '100 Ball', 'Club'];
  function seriesTrophies(model) {
    const cfgN = model.cfg.seriesTrophies || {}, today = new Date().toISOString().slice(0, 10);
    const pending = new Set((model.data.fixtures || []).filter(f => String(f.date) >= today).map(f => f.tournament));
    const pendPair = new Set((model.data.fixtures || []).filter(f => String(f.date) >= today && !/final/i.test(f.title || '')).map(f => f.tournament + '|' + [f.a, f.b].sort().join('|')));
    const trophies = new Map();
    // a tournament played as pair series (e.g. WTC: AUS v ENG is an Ashes) splits into one edition per pair; the final is left out.
    // A pair's series counts as finished once another pair has started a series after its last match.
    const units = [];
    [...model.tours.values()].forEach(t => {
      if (!t.pairSeries) { units.push({ t, ms: t.matches.filter(m => m._teams.length === 2), k: t.key }); return; }
      const g = new Map(); t.matches.filter(m => m._teams.length === 2 && !m._final).forEach(m => { const k = m._teams.map(x => x.name).sort().join('|'); if (!g.has(k)) g.set(k, []); g.get(k).push(m); });
      const starts = [...g.values()].map(a => String(a[0].date).slice(0, 10));
      g.forEach((a, k) => { const end = String(a[a.length - 1].date).slice(0, 10); units.push({ t, ms: a, k: t.key + '-' + slug(k.replace('|', ' v ')), pair: true, open: [...pendPair].some(x => t.matches.some(m => x === m.tournament + '|' + [...new Set(a.flatMap(mm => mm.teams))].sort().join('|'))) || (!starts.some(st => st > end) && ![...pending].some(x => t.matches.some(m => m.tournament === x))) }); });
    });
    units.forEach(({ t, ms, k: ek, pair, open }) => {
      if (!ms.length) return;
      const names = [...new Set(ms.flatMap(m => m._teams.map(x => x.name)))];
      if (names.length !== 2 || !ms.every(m => m._teams.every(x => x.category === 'International'))) return;
      if (!pair && !t.series && !/ashes|trophy|series/i.test(t.name) && !(model.cfg.seriesTrophies || {})[t.key]) return; // one-off cups and finals are not bilateral series
      const pk = names.slice().sort().join('|'), teamObj = n => ms[0]._teams.find(x => x.name === n) || ms[1] && ms[1]._teams.find(x => x.name === n);
      let T = trophies.get(pk);
      if (!T) { const [a, b] = names.slice().sort(); T = { key: slug(pk.replace('|', ' v ')), pair: pk, a: teamObj(a), b: teamObj(b), name: (cfgN[pk] && cfgN[pk].name) || cfgN[pk] || SERIES_NAMES[pk] || `${a}–${b} Trophy`, editions: [] }; trophies.set(pk, T); }
      const live = (pair && open) || (!pair && (ms.some(m => pending.has(m.tournament)) || [...pending].some(x => t.matches.some(m => m.tournament === x))));
      const byF = {};
      ms.forEach(m => { const f = m.format, o = byF[f] || (byF[f] = { f, p: 0, w: {}, d: 0, ms: [] }); o.p++; o.ms.push(m);
        if (m._winner) o.w[m._winner.name] = (o.w[m._winner.name] || 0) + 1; else o.d++; });
      const formats = Object.values(byF).sort((x, y) => FMT_ORDER.indexOf(x.f) - FMT_ORDER.indexOf(y.f)).map(o => {
        const wa = o.w[T.a.name] || 0, wb = o.w[T.b.name] || 0;
        return { ...o, wa, wb, winner: live ? null : wa > wb ? T.a : wb > wa ? T.b : null, drawn: !live && wa === wb, live }; });
      T.editions.push({ t, k: ek, pair: !!pair, start: String(ms[0].date).slice(0, 10), end: String(ms[ms.length - 1].date).slice(0, 10), formats, live });
    });
    trophies.forEach(T => {
      T.editions.sort((x, y) => x.start.localeCompare(y.start));
      // tallies per team and format: series won / drawn / lost
      T.tally = {}; T.editions.forEach(e => e.formats.forEach(f => { if (f.live) return; const k = f.f, o = T.tally[k] || (T.tally[k] = { f: k, a: { w: 0, d: 0, l: 0 }, b: { w: 0, d: 0, l: 0 } });
        if (f.drawn) { o.a.d++; o.b.d++; } else if (f.winner === T.a) { o.a.w++; o.b.l++; } else { o.b.w++; o.a.l++; } }));
      T.holder = {}; FMT_ORDER.forEach(k => { const last = T.editions.slice().reverse().map(e => e.formats.find(f => f.f === k && !f.live)).find(Boolean); if (last) T.holder[k] = last.drawn ? (T.holder[k] || null) : last.winner; });
    });
    const list = [...trophies.values()].sort((x, y) => y.editions.length - x.editions.length || x.name.localeCompare(y.name));
    // a team's series cabinet
    const teamCabinet = team => list.filter(T => T.a === team || T.b === team || T.a.name === team.name || T.b.name === team.name).map(T => {
      const side = T.a.name === team.name ? 'a' : 'b';
      return { T, opp: side === 'a' ? T.b : T.a, rows: Object.values(T.tally).sort((x, y) => FMT_ORDER.indexOf(x.f) - FMT_ORDER.indexOf(y.f)).map(o => ({ f: o.f, ...o[side] })) }; });
    // a player's series cabinet: series (per format) won or drawn by his team while he played in that format of that edition
    const playerCabinet = p => { const out = [];
      list.forEach(T => T.editions.forEach(e => e.formats.forEach(f => { if (f.live) return;
        const x = p.matches.find(x => f.ms.includes(x.m) && x.team); if (!x) return;
        const res = f.drawn ? 'drawn' : f.winner && f.winner.name === x.team.name ? 'won' : 'lost';
        out.push({ T, e, f: f.f, team: x.team, res, score: x.team.name === T.a.name ? `${f.wa}–${f.wb}` : `${f.wb}–${f.wa}`, played: f.ms.filter(m => p.matches.some(y => y.m === m)).length }); })));
      return out; };
    return { list, byKey: new Map(list.map(T => [T.key, T])), teamCabinet, playerCabinet };
  }

  // player trophy cabinet: team titles he played in, runner-up finishes, tournament awards, Team of the Tournament picks
  function playerCabinet(model, p) {
    const L = legacy(model), out = { titles: [], runnerUp: [], awards: [], xi: [], potm: 0, potmBy: new Map() };
    const byTour = new Map(); p.matches.forEach(x => { const t = x.m._tour; if (!t) return; let e = byTour.get(t); if (!e) byTour.set(t, e = { n: 0, teams: new Map(), final: false, cap: false }); e.n++; e.teams.set(x.team, (e.teams.get(x.team) || 0) + 1); if (x.m._final) { e.final = true; if (x.captain) e.cap = true; }
      if (x.potm) { out.potm++; const k = t.competition || t.name; out.potmBy.set(k, (out.potmBy.get(k) || 0) + 1); } });
    byTour.forEach((e, t) => { const o = L.tours.find(z => z.t === t); if (!o) return;
      if (o.champ && e.teams.has(o.champ)) out.titles.push({ o, team: o.champ, n: e.n, final: e.final, cap: e.cap });
      if (o.runner && e.teams.has(o.runner)) out.runnerUp.push({ o, team: o.runner, n: e.n, final: e.final });
      if (!t._champ) return; // individual awards only for finished tournaments
      const A = awards(model, t); A.list.forEach(a => { if (a.p === p) out.awards.push({ o, id: a.id, name: a.name, value: a.value }); });
      const pick = (A.xi || []).find(z => z.p === p); if (pick) out.xi.push({ o, captain: !!pick.captain }); });
    out.finals = p.matches.filter(x => x.m._final && x.team).length; out.finalsWon = p.matches.filter(x => x.m._final && x.team && x.m._winner === x.team).length;
    const byDate = (a, b) => a.o.start < b.o.start ? 1 : -1;
    out.titles.sort(byDate); out.runnerUp.sort(byDate); out.awards.sort(byDate); out.xi.sort(byDate);
    return out;
  }
  // win record in the matches he played, by international format and by domestic competition, against his team's record
  // in the same tournaments (uploaded scorecards only, so "played" is certain)
  function playerWinRecord(model, p) {
    const rows = new Map(), row = (k, label, grp) => { let r = rows.get(k); if (!r) rows.set(k, r = { k, label, grp, p: 0, w: 0, l: 0, o: 0, tp: 0, tw: 0, tl: 0, pairs: new Set() }); return r; };
    const add = (r, m, team) => { r.p++; if (m._winner === team) r.w++; else if (m._winner) r.l++; else r.o++; r.pairs.add(team.name + '|' + m._tour.key); };
    p.matches.forEach(x => { const m = x.m; if (m.lite || !x.team || m._teams.length !== 2) return;
      const intl = x.team.category === 'International';
      const k = intl ? 'I|' + m.format : 'D|' + (m._tour.league || m._tour.competition || m._tour.name);
      add(row(k, intl ? FMT_NAME(m.format) : (m._tour.league || m._tour.competition || m._tour.name), intl ? 'International' : 'Domestic'), m, x.team);
      add(row('T|' + x.team.name, x.team.name, 'By team'), m, x.team);
      add(row('ALL', 'All matches', 'Overall'), m, x.team); });
    // team record in the same tournaments (scorecard matches), for comparison
    const tm = new Map(); model.matches.forEach(m => { if (m.lite || m._teams.length !== 2) return; m._teams.forEach(t => { const k = t.name + '|' + m._tour.key; let o = tm.get(k); if (!o) tm.set(k, o = { p: 0, w: 0, l: 0 }); o.p++; if (m._winner === t) o.w++; else if (m._winner) o.l++; }); });
    rows.forEach(r => { r.pairs.forEach(k => { const o = tm.get(k); if (o) { r.tp += o.p; r.tw += o.w; r.tl += o.l; } });
      r.pct = r.p ? r.w / r.p : null; r.tpct = r.tp ? r.tw / r.tp : null;
      const op = r.tp - r.p, ow = r.tw - r.w; r.wo = { p: op, w: ow, pct: op > 0 ? ow / op : null }; delete r.pairs; });
    const order = { Overall: 0, International: 1, Domestic: 2, 'By team': 3 }, fo = ['T10', 'T20', 'ODI', 'Test'];
    return [...rows.values()].sort((a, b) => order[a.grp] - order[b.grp] || (a.grp === 'International' ? fo.indexOf(a.k.slice(2)) - fo.indexOf(b.k.slice(2)) : b.p - a.p));
  }
  // record watch: players close to a round number or to the all-time lead (scorecard totals, active players only)
  function recordWatch(model, max = 12) {
    // the same Career totals as the player page (STUMPS totals + every scorecard since), so a milestone never shows as "needed" after the profile has passed it
    const L = legacy(model), agg = aggregate(model, {}), out = [];
    const active = r => r.p.matches.some(x => (new Date(L.lastDate) - new Date(mDate(x.m))) / 864e5 <= 365);
    const cs = new Map(); agg.forEach(r => { const c = playerScopes(model, r.p).find(o => o.kind === 'career'); cs.set(r.p, c ? c.s : null); });
    const potm = new Map(); model.players.forEach(p => potm.set(p, p.matches.filter(x => x.potm).length));
    const C = (r, k, f) => { const c = cs.get(r.p); return c && c[k] != null ? c[k] : f(r); };
    const stats = [{ k: 'r', l: 'runs', v: r => C(r, 'r', r => r.bat.r), step: 500 }, { k: 'w', l: 'wickets', v: r => C(r, 'w', r => r.bowl.w), step: 50 }, { k: 'm', l: 'matches', v: r => C(r, 'm', r => r.m), step: 50 }, { k: 'potm', l: 'Player of the Match awards', v: r => C(r, 'potm', r => potm.get(r.p) || 0), step: 10 }];
    stats.forEach(s => { const sorted = agg.slice().sort((a, b) => s.v(b) - s.v(a)); const lead = sorted[0];
      sorted.forEach((r, i) => { if (!active(r)) return; const v = s.v(r); if (!v) return; const next = (Math.floor(v / s.step) + 1) * s.step, need = next - v;
        if (need <= s.step * 0.1) out.push({ p: r.p, need, target: next, l: s.l, kind: 'mark', urg: need / s.step });
        if (i > 0 && lead && lead.p !== r.p) { const gap = s.v(lead) - v + 1; if (gap <= Math.max(3, s.step * 0.1)) out.push({ p: r.p, need: gap, target: null, l: s.l, kind: 'lead', urg: gap / s.step / 2, leader: lead.p }); } }); });
    return out.sort((a, b) => a.urg - b.urg).slice(0, max);
  }

  // ---------- tournament leaderboards: batting and bowling only (no fielding) ----------
  // Minimums keep small samples off the rate tables. They grow with the tournament: an average needs 3 innings
  // or 30% of the most innings anyone played (whichever is more); strike rate 15 balls or 30% of the most balls faced;
  // bowling average and strike rate 3 wickets or 20% of the leading wicket-taker's total; economy 12 balls or 30% of the most balls bowled.
  function tourLeaders(model, tourKey, k = 5) {
    const rows = aggregate(model, { tour: tourKey });
    const top = (fn, filt) => rows.filter(filt).sort(fn).slice(0, k);
    const mx = f => rows.reduce((a, r) => Math.max(a, f(r) || 0), 0);
    const M0 = { inn: Math.max(3, Math.ceil(0.3 * mx(r => r.bat.inn))), bf: Math.max(15, Math.ceil(0.3 * mx(r => r.bat.b))), wkts: Math.max(3, Math.ceil(0.2 * mx(r => r.bowl.w))), bb: Math.max(12, Math.ceil(0.3 * mx(r => r.bowl.balls))) };
    return {
      min: M0,
      bat: [
        { id: 'runs', l: 'Most runs', rows: top((a, b) => b.bat.r - a.bat.r || a.bat.b - b.bat.b, r => r.bat.r > 0), v: r => r.bat.r, sub: r => `${r.bat.inn} inns · HS ${r.bat.hs}${r.bat.hsNo ? '*' : ''}` },
        { id: 'avg', l: 'Highest average', rows: top((a, b) => b.bat.avg - a.bat.avg, r => r.bat.inn >= M0.inn && r.bat.avg != null), v: r => r.bat.avg.toFixed(2), sub: r => `${r.bat.r} runs · ${r.bat.inn} inns` },
        { id: 'sr', l: 'Highest strike rate', rows: top((a, b) => b.bat.sr - a.bat.sr, r => r.bat.b >= M0.bf && r.bat.sr != null), v: r => r.bat.sr.toFixed(1), sub: r => `${r.bat.r} runs off ${r.bat.b} balls` },
        { id: 'f4', l: 'Most fours', rows: top((a, b) => b.bat.f4 - a.bat.f4, r => r.bat.f4 > 0), v: r => r.bat.f4, sub: r => `${r.bat.inn} inns` },
        { id: 's6', l: 'Most sixes', rows: top((a, b) => b.bat.s6 - a.bat.s6, r => r.bat.s6 > 0), v: r => r.bat.s6, sub: r => `${r.bat.inn} inns` },
        { id: 'f100', l: 'Most hundreds', rows: top((a, b) => b.bat.f100 - a.bat.f100 || b.bat.r - a.bat.r, r => r.bat.f100 > 0), v: r => r.bat.f100, sub: r => `HS ${r.bat.hs}${r.bat.hsNo ? '*' : ''}` },
        { id: 'f50', l: 'Most fifties', rows: top((a, b) => b.bat.f50 - a.bat.f50 || b.bat.r - a.bat.r, r => r.bat.f50 > 0), v: r => r.bat.f50, sub: r => `${r.bat.r} runs` }
      ],
      bowl: [
        { id: 'wkts', l: 'Most wickets', rows: top((a, b) => b.bowl.w - a.bowl.w || a.bowl.r - b.bowl.r, r => r.bowl.w > 0), v: r => r.bowl.w, sub: r => `Best ${r.bowl.bw}-${r.bowl.br}` },
        { id: 'bavg', l: 'Best average', rows: top((a, b) => a.bowl.avg - b.bowl.avg, r => r.bowl.w >= M0.wkts && r.bowl.avg != null), v: r => r.bowl.avg.toFixed(2), sub: r => `${r.bowl.w} wkts` },
        { id: 'econ', l: 'Best economy', rows: top((a, b) => a.bowl.econ - b.bowl.econ, r => r.bowl.balls >= M0.bb && r.bowl.econ != null), v: r => r.bowl.econ.toFixed(2), sub: r => `${ballsToOvers(r.bowl.balls)} overs` },
        { id: 'bsr', l: 'Best strike rate', rows: top((a, b) => a.bowl.sr - b.bowl.sr, r => r.bowl.w >= M0.wkts && r.bowl.sr != null), v: r => r.bowl.sr.toFixed(1), sub: r => `${r.bowl.w} wkts · balls per wicket` },
        { id: 'dots', l: 'Most dot balls', rows: top((a, b) => b.bowl.dots - a.bowl.dots, r => r.bowl.dots > 0), v: r => r.bowl.dots, sub: r => `${ballsToOvers(r.bowl.balls)} overs` },
        { id: 'w3', l: 'Most 3-wicket hauls', rows: top((a, b) => (b.bowl.w3 + b.bowl.w5) - (a.bowl.w3 + a.bowl.w5) || b.bowl.w - a.bowl.w, r => r.bowl.w3 + r.bowl.w5 > 0), v: r => r.bowl.w3 + r.bowl.w5, sub: r => `${r.bowl.w} wkts` },
        { id: 'w5', l: 'Most 5-wicket hauls', rows: top((a, b) => b.bowl.w5 - a.bowl.w5 || b.bowl.w - a.bowl.w, r => r.bowl.w5 > 0), v: r => r.bowl.w5, sub: r => `Best ${r.bowl.bw}-${r.bowl.br}` }
      ]
    };
  }

  // ---------- match preview: head-to-head in the same format, best batters and bowlers against this opponent ----------
  function matchPreview(model, aRaw, bRaw, fmt, squads) {
    const tn = r => teamInfo(r, model.cfg).name, A = tn(aRaw), B = tn(bRaw);
    const pk = name => model.players.get(model.canonKey(name)) || null;
    const ms = model.matches.filter(m => m._teams.length === 2 && m._teams.some(t => t.name === A) && m._teams.some(t => t.name === B) && (!fmt || m.format === fmt));
    const side = name => m => m._teams.find(t => t.name === name);
    const res = { A, B, fmt, played: ms.length, winsA: 0, winsB: 0, other: 0, last: [], full: 0, hi: {}, bat: { [A]: [], [B]: [] }, bowl: { [A]: [], [B]: [] }, duels: [] };
    ms.forEach(m => { if (m._winner && m._winner.name === A) res.winsA++; else if (m._winner && m._winner.name === B) res.winsB++; else res.other++;
      [A, B].forEach(n => { const t = side(n)(m); m.innings.filter(i => i._team === t).forEach(i => { if (!res.hi[n] || i.total > res.hi[n].total) res.hi[n] = { total: i.total, wkts: i.wkts, m }; }); }); });
    res.last = ms.slice(-5).reverse().map(m => ({ m, winner: m._winner ? m._winner.name : null, text: m.resultText, date: m.date }));
    // streak: consecutive wins by the same side from the latest meeting backwards
    let sk = null, sn = 0; for (const m of ms.slice().reverse()) { const w = m._winner ? m._winner.name : null; if (!w) break; if (sk === null) sk = w; if (w !== sk) break; sn++; } res.streak = sk ? { team: sk, n: sn } : null;
    const full = ms.filter(m => !m.lite); res.full = full.length;
    const bat = new Map(), bowl = new Map(), duel = new Map();
    full.forEach(m => m.innings.forEach(i => {
      const batTeam = i._team.name, bowlTeam = i._opp ? i._opp.name : null;
      i.batting.filter(e => !e.placeholder).forEach(e => { const p = pk(e.name), k = (p ? p.key : e.name) + '|' + batTeam;
        const o = bat.get(k) || { p, name: p ? p.name : e.name, team: batTeam, inns: 0, r: 0, b: 0, outs: 0, hs: -1, hsNo: false, f50: 0 };
        if (e.b || e.out || e.r) { o.inns++; o.r += e.r || 0; o.b += e.b || 0; if (e.out) o.outs++; if ((e.r || 0) > o.hs) { o.hs = e.r || 0; o.hsNo = !e.out; } if ((e.r || 0) >= 50) o.f50++; }
        bat.set(k, o);
        if (e.out && e.bowler && !/run out|retired/i.test(e.kind || '')) { const bp = pk(e.bowler), dk = (bp ? bp.key : e.bowler) + '>' + k;
          const d = duel.get(dk) || { bowler: bp ? bp.name : e.bowler, bp, bowlTeam, batter: o.name, p: o.p, batTeam, n: 0 }; d.n++; duel.set(dk, d); } });
      i.bowling.forEach(e => { if (!bowlTeam) return; const p = pk(e.name), k = (p ? p.key : e.name) + '|' + bowlTeam;
        const o = bowl.get(k) || { p, name: p ? p.name : e.name, team: bowlTeam, inns: 0, w: 0, r: 0, balls: 0, bw: -1, br: 0 };
        o.inns++; o.w += e.w || 0; o.r += e.r || 0; o.balls += e.balls || 0; if ((e.w || 0) > o.bw || ((e.w || 0) === o.bw && (e.r || 0) < o.br)) { o.bw = e.w || 0; o.br = e.r || 0; }
        bowl.set(k, o); });
    }));
    [A, B].forEach(n => {
      res.bat[n] = [...bat.values()].filter(x => x.team === n && x.inns).sort((x, y) => y.r - x.r || x.b - y.b).slice(0, 5).map(x => ({ ...x, avg: x.outs ? x.r / x.outs : null, sr: x.b ? x.r / x.b * 100 : null }));
      res.bowl[n] = [...bowl.values()].filter(x => x.team === n && x.balls).sort((x, y) => y.w - x.w || (x.r / Math.max(1, x.balls)) - (y.r / Math.max(1, y.balls))).slice(0, 5).map(x => ({ ...x, econ: x.balls ? x.r / (x.balls / 6) : null }));
    });
    res.duels = [...duel.values()].filter(d => d.n >= 2).sort((x, y) => y.n - x.n).slice(0, 6);
    if (squads && squads[A] && squads[B]) squadView(model, res, A, B, squads, pk);
    return res;
  }
  // current squads only: each squad player's record against the other team in any match (whichever team he played for then),
  // and key battles between players who are in the two squads now
  function squadView(model, res, A, B, squads, pk) {
    const bat = new Map(), bowl = new Map(), duel = new Map(), opp = { [A]: B, [B]: A };
    model.matches.forEach(m => { if (m.lite || m._teams.length !== 2) return; m.innings.forEach(i => {
      const bt = i._team && i._team.name, ft = i._opp && i._opp.name; if (!bt || !ft) return;
      [A, B].forEach(n => { const o2 = opp[n];
        if (ft === o2) i.batting.forEach(e => { if (e.placeholder) return; const p = pk(e.name); if (!p || !squads[n].has(p.key)) return; const k = p.key + '|' + n;
          const o = bat.get(k) || { p, name: p.name, team: n, inns: 0, r: 0, b: 0, outs: 0, hs: -1, hsNo: false, f50: 0 };
          if (e.b || e.out || e.r) { o.inns++; o.r += e.r || 0; o.b += e.b || 0; if (e.out) o.outs++; if ((e.r || 0) > o.hs) { o.hs = e.r || 0; o.hsNo = !e.out; } if ((e.r || 0) >= 50) o.f50++; } bat.set(k, o); });
        if (bt === o2) i.bowling.forEach(e => { const p = pk(e.name); if (!p || !squads[n].has(p.key)) return; const k = p.key + '|' + n;
          const o = bowl.get(k) || { p, name: p.name, team: n, inns: 0, w: 0, r: 0, balls: 0, bw: -1, br: 0 };
          o.inns++; o.w += e.w || 0; o.r += e.r || 0; o.balls += e.balls || 0; if ((e.w || 0) > o.bw || ((e.w || 0) === o.bw && (e.r || 0) < o.br)) { o.bw = e.w || 0; o.br = e.r || 0; } bowl.set(k, o); });
      });
      // battles: a batter now in one squad dismissed by a bowler now in the other, in any match between them
      i.batting.forEach(e => { if (e.placeholder || !e.out || !e.bowler || /run out|retired/i.test(e.kind || '')) return; const p = pk(e.name), bp = pk(e.bowler); if (!p || !bp) return;
        [[A, B], [B, A]].forEach(([x, y]) => { if (!squads[x].has(p.key) || !squads[y].has(bp.key)) return; const dk = bp.key + '>' + p.key;
          const d = duel.get(dk) || { bowler: bp.name, bp, bowlTeam: y, batter: p.name, p, batTeam: x, n: 0 }; d.n++; duel.set(dk, d); }); });
    }); });
    [A, B].forEach(n => {
      res.bat[n] = [...bat.values()].filter(x => x.team === n && x.inns).sort((x, y) => y.r - x.r || x.b - y.b).slice(0, 5).map(x => ({ ...x, avg: x.outs ? x.r / x.outs : null, sr: x.b ? x.r / x.b * 100 : null }));
      res.bowl[n] = [...bowl.values()].filter(x => x.team === n && x.balls).sort((x, y) => y.w - x.w || (x.r / Math.max(1, x.balls)) - (y.r / Math.max(1, y.balls))).slice(0, 5).map(x => ({ ...x, econ: x.balls ? x.r / (x.balls / 6) : null }));
    });
    res.duels = [...duel.values()].filter(d => d.n >= 2).sort((x, y) => y.n - x.n).slice(0, 6);
    res.squads = true;
  }

  // ---------- Player and Team of the Week (Monday to Sunday, uploaded scorecards only) ----------
  const isoDay = d => { const x = new Date(d); return new Date(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())); };
  const weekStart = d => { const x = isoDay(d), wd = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - wd); return x.toISOString().slice(0, 10); };
  function weekList(model) {
    const s = new Map(); model.matches.forEach(m => { if (m.lite || !m.date) return; const k = weekStart(m.date.slice(0, 10)); s.set(k, (s.get(k) || 0) + 1); });
    return [...s.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([from, n]) => ({ from, to: new Date(Date.parse(from) + 6 * 864e5).toISOString().slice(0, 10), n }));
  }
  function weekAwards(model, from) {
    const to = new Date(Date.parse(from) + 6 * 864e5).toISOString().slice(0, 10);
    const ms = new Set(model.matches.filter(m => !m.lite && m.date && m.date.slice(0, 10) >= from && m.date.slice(0, 10) <= to));
    const pts = new Map();
    model.players.forEach(p => p.matches.forEach(x => { if (!ms.has(x.m)) return;
      const o = pts.get(p) || { p, pts: 0, bat: 0, bowl: 0, m: 0, r: 0, b: 0, outs: 0, hs: -1, w: 0, rc: 0, balls: 0, bw: -1, br: 0, potm: 0, team: null, teams: new Set() }; pts.set(p, o);
      o.m++; o.pts += mvpPoints(x); if (x.potm) o.potm++; if (x.team) { o.team = x.team; o.teams.add(x.team.name); }
      x.bat.forEach(({ e }) => { o.bat += e.r + e.f4 + 2 * e.s6; o.r += e.r; o.b += e.b; if (e.out) o.outs++; if (e.r > o.hs) o.hs = e.r; });
      x.bowl.forEach(({ e }) => { o.bowl += 25 * e.w + e.dots; o.w += e.w; o.rc += e.r; o.balls += e.balls; if (e.w > o.bw || (e.w === o.bw && e.r < o.br)) { o.bw = e.w; o.br = e.r; } }); }));
    const all = [...pts.values()].sort((a, b) => b.pts - a.pts);
    const xi = [], used = new Set(), take = (arr, n) => arr.filter(o => !used.has(o.p)).slice(0, n).forEach(o => { used.add(o.p); xi.push(o); });
    take(all.filter(o => o.r > 0).sort((a, b) => b.bat - a.bat), 5);
    take(all.filter(o => o.w > 0).sort((a, b) => b.bowl - a.bowl), 4);
    take(all.slice(), 11 - xi.length);
    const ins = [...ms].flatMap(m => m.innings), rpw = Math.max(5, ins.reduce((a, i) => a + i.total, 0) / Math.max(1, ins.reduce((a, i) => a + i.wkts, 0)));
    xi.forEach(o => o.role = o.w * rpw > 1.6 * o.r ? 'Bowler' : o.r > 1.6 * o.w * rpw ? 'Batter' : 'All-rounder');
    const order = { Batter: 0, 'All-rounder': 1, Bowler: 2 }; xi.sort((a, b) => order[a.role] - order[b.role] || b.pts - a.pts);
    if (all[0]) { const c = xi.find(o => o.p === all[0].p); if (c) c.captain = true; }
    return { from, to, matches: [...ms], player: all[0] || null, top: all.slice(0, 5), xi: xi.length >= 6 ? xi : [] };
  }
  // the week to feature: the last finished week with scorecards (or the current one if nothing earlier)
  function featuredWeek(model, today) {
    const t = today || new Date().toISOString().slice(0, 10), cur = weekStart(t), L = weekList(model);
    return (L.find(w => w.from < cur) || L[0] || null);
  }

  // ---------- milestone log from scorecards: the exact match where each career milestone was reached ----------
  function milestoneLog(model) {
    const steps = { ...DEFAULT_STEPS, ...(model.cfg.milestoneSteps || {}) }, out = [];
    model.players.forEach(p => {
      const xs = p.matches.filter(x => !x.m.lite && x.m.date).slice().sort((a, b) => a.m.date.localeCompare(b.m.date));
      const c = { r: 0, w: 0, f4: 0, s6: 0, m: 0 }; let inn = 0, winn = 0;
      xs.forEach(x => { const before = { ...c }; c.m++;
        x.bat.forEach(({ e }) => { if (e.b || e.out || e.r) inn++; c.r += e.r || 0; c.f4 += e.f4 || 0; c.s6 += e.s6 || 0; });
        x.bowl.forEach(({ e }) => { winn++; c.w += e.w || 0; });
        Object.keys(c).forEach(k => { const st = steps[k]; if (!st || st <= 0) return; for (let v = (Math.floor(before[k] / st) + 1) * st; v <= c[k]; v += st)
          out.push({ p, stat: k, value: v, date: x.m.date.slice(0, 10), m: x.m, team: x.team, inns: k === 'w' ? winn : k === 'm' ? c.m : inn, matches: c.m }); }); });
    });
    return out.sort((a, b) => b.date.localeCompare(a.date) || b.value - a.value);
  }

  // ---------- POSTER FEED: every poster-worthy event, worked out from the scorecards ----------
  // Each poster has a fixed id, so the same event always gives the same poster and the owner's
  // edits (stored in config.posters) stay attached to it. Nothing here is guessed: every number
  // comes from an uploaded scorecard, and winners come only from finals, the champion the owner set
  // or the per-format series results.
  const PSTEP = {
    r: { list: [], every: 500 },
    w: { list: [50, 100, 150, 200, 250, 300, 400, 500], every: 100 },
    f4: { list: [50, 100, 150, 200, 250, 300, 400, 500], every: 100 },
    s6: { list: [25, 50, 75, 100, 150, 200, 250, 300, 400, 500], every: 100 },
    f50: { list: [10, 25, 50, 75, 100], every: 25 },
    f100: { list: [1, 5, 10, 15, 20], every: 5 },
    h3: { list: [5, 10, 15, 20], every: 10 },
    h5: { list: [1, 5, 10, 15, 20], every: 5 },
    m: { list: [50, 100, 150, 200, 250, 300, 400, 500], every: 100 },
    cm: { list: [50, 100, 150, 200], every: 50 },
    cw: { list: [25, 50, 75, 100], every: 25 }
  };
  // every threshold crossed when a running total goes from a to b
  function crossed(k, a, b) {
    const s = PSTEP[k], out = []; if (b <= a) return out;
    const last = s.list.length ? s.list[s.list.length - 1] : 0;
    s.list.forEach(v => { if (v > a && v <= b) out.push(v); });
    for (let v = last + s.every; v <= b; v += s.every) if (v > a) out.push(v);
    return out;
  }
  const PLBL = {
    r: ['CAREER RUNS', 'career runs'], w: ['CAREER WICKETS', 'career wickets'], f4: ['CAREER FOURS', 'career fours'], s6: ['CAREER SIXES', 'career sixes'],
    f50: ['HALF-CENTURIES', 'half-centuries'], f100: ['CENTURIES', 'centuries'], h3: ['THREE-WICKET HAULS', 'three-wicket hauls'], h5: ['FIVE-WICKET HAULS', 'five-wicket hauls'],
    m: ['MATCHES', 'matches'], cm: ['MATCHES AS CAPTAIN', 'matches as captain'], cw: ['WINS AS CAPTAIN', 'wins as captain']
  };
  const PMON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], pdt = d => { const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${+dd} ${PMON[+m - 1]} ${y}`; };
  const nth = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const marginTxt = m => { const r = m.result || {}; if (!r.margin) return ''; return `by ${r.innings ? 'an innings and ' : ''}${r.margin} ${r.type === 'runs' ? (r.margin === 1 ? 'run' : 'runs') : (r.margin === 1 ? 'wicket' : 'wickets')}`; };
  const scoreOf = (m, t) => m.innings.filter(i => i._team === t).map(i => `${i.total}/${i.wkts}`).join(' & ') || '–';
  function posterFeed(model) {
    const out = [], ms = model.matches.filter(m => !m.lite && m.date && m._teams.length === 2);
    const D = m => String(m.date).slice(0, 10);
    const add = o => { o.seq = o.seq || 0; out.push(o); };
    const byM = new Map(); model.players.forEach(p => p.matches.forEach(x => { if (!x.p) x.p = p; let a = byM.get(x.m); if (!a) byM.set(x.m, a = []); a.push(x); }));
    const opp = (m, t) => m._teams.find(x => x !== t);
    // ---- match results and Player of the Match ----
    ms.forEach((m, i) => {
      const [a, b] = m._teams, w = m._winner, l = w ? opp(m, w) : null, T = m._tour, stage = m.title && !/^match\b/i.test(m.title) ? m.title : '';
      const bats = m.innings.flatMap(n => n.batting.filter(e => !e.placeholder).map(e => ({ e, t: n._team }))).sort((x, y) => y.e.r - x.e.r || x.e.b - y.e.b);
      const bowls = m.innings.flatMap(n => n.bowling.map(e => ({ e, t: n._opp }))).sort((x, y) => y.e.w - x.e.w || x.e.r - y.e.r);
      const tb = bats[0], bw = bowls[0];
      const r = m.result || {};
      const title = w ? (m._final ? `${w.name} win the final` : `${w.name} win`) : r.type === 'draw' ? 'Match drawn' : /tie/i.test(m.resultText || '') ? 'Match tied' : 'No result';
      const sub = w ? `Beat ${l.name} ${marginTxt(m)}`.trim() : `${a.name} v ${b.name}`;
      const stats = [[a.code, scoreOf(m, a)], [b.code, scoreOf(m, b)]];
      if (tb && tb.e.r > 0) stats.push(['Top score', `${tb.e.name} ${tb.e.r}${tb.e.out ? '' : '*'} (${tb.e.b})`]);
      if (bw && bw.e.w > 0) stats.push(['Best bowling', `${bw.e.name} ${bw.e.w}/${bw.e.r}`]);
      const cap = [`${a.name} ${scoreOf(m, a)}; ${b.name} ${scoreOf(m, b)}.`, w ? `${w.name} won ${marginTxt(m)}.`.replace(' .', '.') : '', tb && tb.e.r > 0 ? `${tb.e.name} top-scored with ${tb.e.r}${tb.e.out ? '' : '*'} off ${tb.e.b} balls.` : '', bw && bw.e.w > 0 ? `${bw.e.name} took ${bw.e.w}/${bw.e.r}.` : '', `${T.name}${stage ? ', ' + stage : ''}, ${m.format}.`].filter(Boolean).join(' ');
      add({ id: 'r-' + m.id, type: 'result', cat: m._ko ? 'tournament' : 'match', tpl: 'result', date: D(m), seq: i, title, sub, kicker: `${T.name}${stage ? ' · ' + stage : ''}`, stats, cap, pri: 30 + (m._final ? 40 : m._ko ? 20 : 0), m, t: w || a, t2: w ? l : b, tour: T });
      const pxx = (byM.get(m) || []).find(x => x.potm) || null;
      if (pxx) {
        const p = pxx.p, R = pxx.bat.reduce((s, { e }) => [s[0] + e.r, s[1] + e.b, s[2] || !e.out ? 1 : 0, s[3] + e.f4, s[4] + e.s6], [0, 0, 0, 0, 0]), W = pxx.bowl.reduce((s, { e }) => [s[0] + e.w, s[1] + e.r], [0, 0]);
        const st = []; if (pxx.bat.length) st.push(['Runs', `${R[0]}${pxx.bat.every(({ e }) => !e.out) ? '*' : ''} (${R[1]})`]); if (pxx.bowl.length) st.push(['Bowling', `${W[0]}/${W[1]}`]); if (R[4]) st.push(['Sixes', R[4]]); if (R[3]) st.push(['Fours', R[3]]);
        const big = R[0] >= 100 || W[0] >= 5 ? 25 : R[0] >= 50 || W[0] >= 3 ? 10 : 0;
        add({ id: 'potm-' + m.id, type: 'potm', cat: 'match', tpl: 'result', look: 'potm', date: D(m), seq: i + 0.1, title: 'Player of the Match', sub: `${p.name} · ${pxx.team ? pxx.team.name : ''}`, kicker: `${a.code} v ${b.code} · ${T.name}`, stats: st, cap: `${p.name} was Player of the Match for ${pxx.team ? pxx.team.name : 'his team'} against ${(opp(m, pxx.team) || {}).name || ''} in ${T.name}${stage ? ' (' + stage + ')' : ''}${pxx.bat.length ? `, scoring ${R[0]} off ${R[1]} balls` : ''}${W[0] ? `${pxx.bat.length ? ' and' : ','} taking ${W[0]}/${W[1]}` : ''}.`, pri: 25 + big + (m._final ? 30 : 0), m, p, t: pxx.team, tour: T });
      }
    });
    // ---- player milestones, career records and fastest-to runs: one pass in match order ----
    const cum = new Map(), lead = {}, fast = {}, recs = {}, idx = new Map(ms.map((m, i) => [m, i]));
    const LEAD_MIN = { r: 1000, w: 50, f4: 100, s6: 50, f100: 3, f50: 10, m: 50, potm: 10 };
    const LEAD_LBL = { r: 'Most career runs', w: 'Most career wickets', f4: 'Most career fours', s6: 'Most career sixes', f100: 'Most centuries', f50: 'Most half-centuries', m: 'Most matches', potm: 'Most Player of the Match awards' };
    const fmtN = {}; // matches played per format so far (records start once a format has 30 scorecards)
    ms.forEach((m, i) => {
      const d = D(m), T = m._tour; fmtN[m.format] = (fmtN[m.format] || 0) + 1;
      const xs2 = byM.get(m) || [];
      xs2.forEach(x => {
        const p = x.p; let c = cum.get(p); if (!c) cum.set(p, c = { r: 0, w: 0, f4: 0, s6: 0, f50: 0, f100: 0, h3: 0, h5: 0, m: 0, cm: 0, cw: 0, potm: 0, inn: 0 });
        const before = { ...c }; c.m++; if (x.potm) c.potm++;
        if (x.captain) { c.cm++; if (m._winner && m._winner === x.team) c.cw++; }
        x.bat.forEach(({ e }) => { if (e.b || e.out || e.r) c.inn++; c.r += e.r || 0; c.f4 += e.f4 || 0; c.s6 += e.s6 || 0; if (e.r >= 100) c.f100++; else if (e.r >= 50) c.f50++; });
        x.bowl.forEach(({ e }) => { c.w += e.w || 0; if (e.w >= 5) c.h5++; if (e.w >= 3) c.h3++; });
        const vs = opp(m, x.team);
        Object.keys(PSTEP).forEach(k => crossed(k, before[k], c[k]).forEach(v => {
          const L = PLBL[k], first = v === 1;
          const title = first ? (k === 'f100' ? 'First LCL century' : 'First five-wicket haul') : `${v.toLocaleString()} ${L[0].toLowerCase()}`;
          const st = [['Runs', c.r.toLocaleString()], ['Wickets', c.w.toLocaleString()], ['Matches', c.m]]; if (k === 'r') st.push(['Innings', c.inn]); if (k === 'f4' || k === 's6') st.push([k === 'f4' ? 'Fours' : 'Sixes', c[k]]); if (k === 'cw' || k === 'cm') st.splice(0, 3, ['As captain', c.cm], ['Wins', c.cw], ['Win %', Math.round(c.cw / c.cm * 100) + '%']);
          const mag = k === 'r' ? v / 500 : k === 'w' ? v / 50 : k === 'm' ? v / 50 : 2;
          add({ id: `ms-${p.key}-${k}-${v}`, type: 'milestone', cat: 'milestone', tpl: 'milestone', date: d, seq: i + 0.2, stat: k, value: v, title, sub: `${p.name} · ${x.team ? x.team.name : ''}`, kicker: 'Career milestone', stats: st,
            cap: `${p.name} reached ${first ? 'a ' + (k === 'f100' ? 'first LCL century' : 'first five-wicket haul') : v.toLocaleString() + ' ' + L[1]} for ${x.team ? x.team.name : 'his team'} against ${vs ? vs.name : ''} in ${T.name} on ${pdt(d)}${k === 'r' ? `, in his ${nth(c.inn)} innings` : ''}.`, pri: 45 + Math.min(30, mag * 4), m, p, t: x.team, tour: T });
        }));
        // fastest to every 500 runs
        crossed('r', before.r, c.r).forEach(v => {
          const f = fast[v];
          if (!f || c.inn < f.inn) {
            if (f || v >= 1000) add({ id: `fast-${v}-${p.key}`, type: 'record', cat: 'record', tpl: 'record', date: d, seq: i + 0.3, title: f ? `Fastest to ${v.toLocaleString()} runs` : `First to ${v.toLocaleString()} runs`, sub: `${p.name} · ${c.inn} innings`, kicker: 'New league record', stats: [['Innings', c.inn], ['Runs', c.r.toLocaleString()], ...(f ? [['Previous', `${f.p.name}, ${f.inn} inns`]] : [])],
              cap: f ? `${p.name} reached ${v.toLocaleString()} runs in ${c.inn} innings, faster than anyone in LCL history. The previous best was ${f.inn} innings by ${f.p.name}.` : `${p.name} became the first player in LCL history to reach ${v.toLocaleString()} career runs, in his ${nth(c.inn)} innings.`, pri: 70 + Math.min(20, v / 250), m, p, t: x.team, tour: T });
            fast[v] = { p, inn: c.inn };
          }
        });
      });
      // career leaders after this match
      Object.keys(LEAD_MIN).forEach(k => {
        let best = lead[k]; const cands = xs2.map(x => [x.p, cum.get(x.p)[k]]).sort((a, b) => b[1] - a[1]);
        const [p, v] = cands[0] || []; if (!p) return;
        if (!best) { lead[k] = { p, v }; return; }
        if (best.p === p) { best.v = Math.max(best.v, v); return; }
        if (v > best.v) {
          if (best.v >= LEAD_MIN[k]) {
            const x = xs2.find(y => y.p === p);
            add({ id: `lead-${k}-${p.key}-${d}`, type: 'record', cat: 'record', tpl: 'record', date: d, seq: i + 0.4, title: 'New league record', sub: `${LEAD_LBL[k]} · ${p.name}`, kicker: LEAD_LBL[k], stats: [[k === 'potm' ? 'Awards' : 'Total', v.toLocaleString()], ['Passed', best.p.name], ['Old record', best.v.toLocaleString()]],
              cap: `${p.name} now holds the LCL record for ${LEAD_LBL[k].toLowerCase()} with ${v.toLocaleString()}, passing ${best.p.name} (${best.v.toLocaleString()}).`, pri: 80, m, p, t: x && x.team, tour: T });
          }
          lead[k] = { p, v };
        }
      });
      // single-match records, per format, once the format has 30 scorecards
      const F = m.format, ready = fmtN[F] > 30;
      m.innings.forEach(n => n.batting.forEach(e => { if (e.placeholder) return;
        const pl = model.players.get(keyOf(e.name)) || null;
        const key = F + '|hs', cur = recs[key];
        if (!cur || e.r > cur.val) { if (cur && ready) add({ id: `rec-hs-${F}-${m.id}-${keyOf(e.name)}`, type: 'record', cat: 'record', tpl: 'record', date: d, seq: i + 0.5, title: 'Highest individual score', sub: `${e.name} ${e.r}${e.out ? '' : '*'} · ${F}`, kicker: `New ${F} record`, stats: [['Runs', `${e.r}${e.out ? '' : '*'}`], ['Balls', e.b], ['Fours', e.f4], ['Sixes', e.s6], ['Old record', `${cur.val} ${cur.who}`]], cap: `${e.name} made ${e.r}${e.out ? '' : '*'} off ${e.b} balls for ${n._team.name} against ${n._opp.name}, the highest individual score in LCL ${F} matches. The old record was ${cur.val} by ${cur.who}.`, pri: 85, m, p: pl, t: n._team, tour: T });
          recs[key] = { val: e.r, who: e.name }; } }));
      m.innings.forEach(n => n.bowling.forEach(e => {
        const key = F + '|bb', cur = recs[key], pl = model.players.get(keyOf(e.name)) || null;
        if (e.w && (!cur || e.w > cur.w || (e.w === cur.w && e.r < cur.r))) { if (cur && ready) add({ id: `rec-bb-${F}-${m.id}-${keyOf(e.name)}`, type: 'record', cat: 'record', tpl: 'record', date: d, seq: i + 0.5, title: 'Best bowling figures', sub: `${e.name} ${e.w}/${e.r} · ${F}`, kicker: `New ${F} record`, stats: [['Figures', `${e.w}/${e.r}`], ['Overs', e.o], ['Dots', e.dots], ['Old record', `${cur.w}/${cur.r} ${cur.who}`]], cap: `${e.name} took ${e.w}/${e.r} for ${n._opp.name} against ${n._team.name}, the best bowling figures in LCL ${F} matches. The old record was ${cur.w}/${cur.r} by ${cur.who}.`, pri: 85, m, p: pl, t: n._opp, tour: T });
          recs[key] = { w: e.w, r: e.r, who: e.name }; } }));
      m.innings.forEach(n => { const key = F + '|tt', cur = recs[key];
        if (!cur || n.total > cur.val) { if (cur && ready) add({ id: `rec-tt-${F}-${m.id}-${n._team.id}`, type: 'team', cat: 'record', tpl: 'team', date: d, seq: i + 0.6, title: 'Highest team score', sub: `${n._team.name} ${n.total}/${n.wkts} · ${F}`, kicker: `New ${F} record`, stats: [['Total', `${n.total}/${n.wkts}`], ['Against', n._opp.name], ['Old record', `${cur.val} ${cur.who}`]], cap: `${n._team.name} made ${n.total}/${n.wkts} against ${n._opp.name} in ${T.name}, the highest team total in LCL ${F} matches. The old record was ${cur.val} by ${cur.who}.`, pri: 80, m, t: n._team, t2: n._opp, tour: T });
          recs[key] = { val: n.total, who: n._team.name }; } });
      if (F !== 'Test' && m._winner && m.innings.length >= 2) {
        const last = m.innings[m.innings.length - 1], first = m.innings[0];
        if (last._team === m._winner) { const key = F + '|ch', cur = recs[key];
          if (!cur || last.total > cur.val) { if (cur && ready) add({ id: `rec-ch-${F}-${m.id}`, type: 'team', cat: 'record', tpl: 'team', date: d, seq: i + 0.6, title: 'Highest successful chase', sub: `${last._team.name} ${last.total}/${last.wkts} · ${F}`, kicker: `New ${F} record`, stats: [['Chased', `${last.total}/${last.wkts}`], ['Target', first.total + 1], ['Against', last._opp.name], ['Old record', `${cur.val} ${cur.who}`]], cap: `${last._team.name} chased down ${first.total + 1} against ${last._opp.name}, finishing on ${last.total}/${last.wkts}. It is the highest successful chase in LCL ${F} matches; the old record was ${cur.val} by ${cur.who}.`, pri: 80, m, t: last._team, t2: last._opp, tour: T });
            recs[key] = { val: last.total, who: last._team.name }; } }
        if (first._team === m._winner && (m.result || {}).type === 'runs') { const key = F + '|df', cur = recs[key];
          if (!cur || first.total < cur.val) { if (cur && ready) add({ id: `rec-df-${F}-${m.id}`, type: 'team', cat: 'record', tpl: 'team', date: d, seq: i + 0.6, title: 'Lowest total defended', sub: `${first._team.name} defended ${first.total} · ${F}`, kicker: `New ${F} record`, stats: [['Defended', `${first.total}/${first.wkts}`], ['Opponent', `${last.total}/${last.wkts}`], ['Old record', `${cur.val} ${cur.who}`]], cap: `${first._team.name} defended just ${first.total} against ${first._opp.name}, bowling them out or holding them to ${last.total}/${last.wkts}. It is the lowest total successfully defended in LCL ${F} matches; the old record was ${cur.val} by ${cur.who}.`, pri: 80, m, t: first._team, t2: first._opp, tour: T });
            recs[key] = { val: first.total, who: first._team.name }; } }
      }
      if (m._winner && (m.result || {}).type === 'runs' && !(m.result || {}).innings) { const key = F + '|bv', cur = recs[key], v = m.result.margin;
        if (!cur || v > cur.val) { if (cur && ready) add({ id: `rec-bv-${F}-${m.id}`, type: 'team', cat: 'record', tpl: 'team', date: d, seq: i + 0.6, title: 'Biggest victory', sub: `${m._winner.name} won by ${v} runs · ${F}`, kicker: `New ${F} record`, stats: [['Margin', `${v} runs`], ['Against', opp(m, m._winner).name], ['Old record', `${cur.val} runs, ${cur.who}`]], cap: `${m._winner.name} beat ${opp(m, m._winner).name} by ${v} runs, the biggest victory by runs in LCL ${F} matches. The old record was ${cur.val} runs by ${cur.who}.`, pri: 80, m, t: m._winner, t2: opp(m, m._winner), tour: T });
          recs[key] = { val: v, who: m._winner.name }; } }
    });
    // ---- team winning streaks ----
    const run = new Map(); let bestRun = null;
    ms.forEach((m, i) => m._teams.forEach(t => {
      const won = m._winner === t, n = won ? (run.get(t) || 0) + 1 : 0; run.set(t, n); if (!won) return;
      if (n === 10 || n === 20 || n === 25 || (n > 25 && n % 5 === 0)) add({ id: `ts-${t.id}-${n}-${D(m)}`, type: 'team', cat: 'team', tpl: 'team', date: D(m), seq: i + 0.7, title: `${n} wins in a row`, sub: `${t.name} · winning streak`, kicker: 'Team achievement', stats: [['Straight wins', n], ['Latest', `v ${opp(m, t).name}`]], cap: `${t.name} have now won ${n} matches in a row, the latest against ${opp(m, t).name} in ${m._tour.name} on ${pdt(D(m))}.`, pri: 55 + n, m, t, tour: m._tour });
      if (n >= 10 && (!bestRun || n > bestRun.n)) { if (bestRun && bestRun.t !== t && n === bestRun.n + 1) add({ id: `rec-streak-${t.id}-${n}`, type: 'team', cat: 'record', tpl: 'team', date: D(m), seq: i + 0.8, title: 'Most consecutive wins', sub: `${t.name} · ${n} in a row`, kicker: 'New league record', stats: [['Straight wins', n], ['Old record', `${bestRun.n}, ${bestRun.t.name}`]], cap: `${t.name} have won ${n} matches in a row, the longest winning run in LCL history. The old record was ${bestRun.n} by ${bestRun.t.name}.`, pri: 85, m, t, tour: m._tour }); bestRun = { t, n }; }
    }));
    // ---- tournaments: start, champions, runners-up and awards ----
    model.tours.forEach(T => {
      const tm = T.matches.filter(m => !m.lite && m.date && m._teams.length === 2); if (!tm.length) return;
      const first = tm[0], lastM = tm[tm.length - 1], teams = [...new Set(tm.flatMap(m => m._teams))];
      add({ id: 'tst-' + T.key, type: 'start', cat: 'tournament', tpl: 'launch', date: D(first), seq: idx.get(first) - 0.5, title: `${T.name} is under way`, sub: `${teams.length} teams · ${T.series ? 'series' : T.type || 'tournament'}`, kicker: 'Tournament start', stats: [['Teams', teams.length], ['Format', first.format], ['Opening match', `${first._teams[0].code} v ${first._teams[1].code}`]], cap: `${T.name} began on ${pdt(D(first))} with ${first._teams[0].name} v ${first._teams[1].name}. ${teams.length} teams: ${teams.map(t => t.name).join(', ')}.`, pri: 50, tour: T, t: first._teams[0], t2: first._teams[1], teams });
      if (T._champ) {
        const fin = tm.filter(m => m._final).pop(), ru = fin && fin._winner === T._champ ? opp(fin, T._champ) : null;
        const pt = !fin && !T.series ? pointsTable(model, T) : [], row = pt.find(r => r.t === T._champ);
        const d = D(fin || lastM), i = idx.get(fin || lastM) + 0.9;
        add({ id: 'tc-' + T.key, type: 'champion', cat: 'tournament', tpl: 'champion', date: d, seq: i, title: 'Champions', sub: `${T._champ.name} · ${T.name}`, kicker: T.name, stats: fin ? [['Final', `${T._champ.code} ${scoreOf(fin, T._champ)}`], ['Runner-up', ru ? `${ru.code} ${scoreOf(fin, ru)}` : '–'], ['Result', marginTxt(fin) || '–']] : row ? [['Played', row.p], ['Won', row.w], ['Points', row.pts]] : [['Matches', tm.length]], cap: fin ? `${T._champ.name} are ${T.name} champions after beating ${ru ? ru.name : 'their opponents'} in the final ${marginTxt(fin)}.` : `${T._champ.name} are ${T.name} champions${row ? `, finishing top of the table with ${row.w} wins from ${row.p} matches` : ''}.`, pri: 95, t: T._champ, t2: ru, tour: T, m: fin || null });
        if (ru) add({ id: 'tru-' + T.key, type: 'runnerup', cat: 'tournament', tpl: 'champion', look: 'silver', date: d, seq: i - 0.05, title: 'Runners-up', sub: `${ru.name} · ${T.name}`, kicker: T.name, stats: [['Final', `${ru.code} ${scoreOf(fin, ru)}`], ['Champions', T._champ.name]], cap: `${ru.name} finish ${T.name} as runners-up, losing the final to ${T._champ.name} ${marginTxt(fin)}.`, pri: 60, t: ru, t2: T._champ, tour: T, m: fin });
        if (tm.length >= 5) {
          const A = awards(model, T), get = id => A.list.find(a => a.id === id), teamIn = p => { const x = p.matches.filter(y => y.m._tour === T && y.team).pop(); return x ? x.team : null; };
          const AW = [['pot', 'MVP · Player of the Tournament', 'mvp'], ['orange', 'Golden Bat', 'bat'], ['purple', 'Golden Ball', 'ball']];
          AW.forEach(([id, name, k]) => { const a = get(id); if (!a || !a.p) return;
            add({ id: `ta-${k}-${T.key}`, type: 'award', cat: 'trophy', tpl: 'trophy', award: k, date: d, seq: i + 0.05, title: name, sub: `${a.p.name} · ${T.name}`, kicker: T.name, stats: [['Total', a.value], ['Tournament', T.name]], cap: `${a.p.name} wins the ${name} at ${T.name} with ${a.value}.`, pri: 75, p: a.p, t: teamIn(a.p), tour: T }); });
          // Emerging Player: best MVP score among players whose first LCL scorecard came in this tournament (3+ matches)
          const em = (A.mvp || []).find(([p]) => { const xs = p.matches.filter(x => !x.m.lite && x.m.date).sort((a, b) => String(a.m.date).localeCompare(String(b.m.date))); return xs.length && xs[0].m._tour === T && xs.filter(x => x.m._tour === T).length >= 3; });
          if (em) add({ id: `ta-emerging-${T.key}`, type: 'award', cat: 'trophy', tpl: 'trophy', award: 'emerging', date: d, seq: i + 0.04, title: 'Emerging Player', sub: `${em[0].name} · ${T.name}`, kicker: T.name, stats: [['MVP points', em[1]], ['Debut', T.name]], cap: `${em[0].name}, playing his first LCL tournament, is the Emerging Player of ${T.name} with ${em[1]} MVP points.`, pri: 65, p: em[0], t: teamIn(em[0]), tour: T });
        }
      }
    });
    // ---- named series won per format ----
    try {
      seriesTrophies(model).list.forEach(SR => SR.editions.forEach(E => E.formats.forEach(f => {
        if (f.live || (!f.winner && !f.drawn)) return; const lastM = f.ms[f.ms.length - 1], wn = f.winner;
        const score = wn ? `${Math.max(f.wa, f.wb)}-${Math.min(f.wa, f.wb)}` : `${f.wa}-${f.wb}`;
        add({ id: `ser-${E.k || E.t.key}-${f.f}`, type: 'series', cat: 'tournament', tpl: 'champion', look: wn ? '' : 'silver', date: D(lastM), seq: (idx.get(lastM) || 0) + 0.95, title: wn ? `${SR.name} winners` : `${SR.name} shared`, sub: `${wn ? wn.name : 'Series drawn'} · ${f.f} ${score}`, kicker: E.t.name, stats: [['Matches', f.p], ['Score', score], ...(f.d ? [['Draws', f.d]] : [])], cap: wn ? `${wn.name} win ${SR.name} (${E.t.name}) ${f.f} series ${score}.` : `${SR.name} (${E.t.name}) ${f.f} series ends level at ${score}.`, pri: 85, t: wn || SR.a || null, tour: E.t });
      })));
    } catch (_) { }
    return out.sort((a, b) => b.date.localeCompare(a.date) || b.seq - a.seq);
  }


  // ---------- over by over: who faced each ball, rebuilt from the STUMPS ball-by-ball data ----------
  // STUMPS gives the runs of every ball (overSeq) but not the batter. We try three ways to place each ball and keep an
  // innings only when the result matches every batter's runs and balls on the scorecard exactly:
  //   1) batters face in batting order, one at a time;  2) normal strike rotation;  3) batters face in order of dismissal.
  function ballLog(model) {
    const K = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''), ent = new Map();
    model.players.forEach(p => p.matches.forEach(x => x.bat.forEach(({ e }) => ent.set(e, p))));
    const val = (inn, ev) => { const t = new Map(); ev.forEach(([b, , r]) => { const x = t.get(b) || [0, 0]; x[0] += r; x[1]++; t.set(b, x); }); return inn.batting.filter(b => !b.placeholder).every(b => { const x = t.get(b) || [0, 0]; return x[0] === b.r && x[1] === b.b; }); };
    const ordSim = (inn, order) => { let bi = 0, u = 0; const ev = []; for (const [oi, ov] of inn.overSeq.entries()) for (const t of ov) { let b = order[bi]; while (b && !b.b) { bi++; b = order[bi]; } if (!b) return null; ev.push([b, oi + 1, t === 'W' ? 0 : +t]); if (++u >= b.b) { bi++; u = 0; } } return ev; };
    const rotSim = inn => { const bats = inn.batting.filter(b => !b.placeholder); if (bats.length < 2) return null; let s = 0, ns = 1, nx = 2, wi = 0; const ev = [], fow = inn.fow || [];
      for (const [oi, ov] of inn.overSeq.entries()) { for (const t of ov) { const b = bats[s]; if (!b) return null; const r = t === 'W' ? 0 : +t; ev.push([b, oi + 1, r]);
        if (t === 'W') { const f = fow[wi++]; const out = f && bats[ns] && K(f.name) === K(bats[ns].name) && K(f.name) !== K(b.name) ? ns : s; if (nx >= bats.length) { if (out === s) return ev; } else { if (out === s) s = nx; else ns = nx; nx++; } }
        else if (r % 2) [s, ns] = [ns, s]; } [s, ns] = [ns, s]; } return ev; };
    const fowSim = inn => { const bats = inn.batting.filter(b => !b.placeholder), used = new Set(), order = [];
      (inn.fow || []).forEach(f => { const b = bats.find(x => !used.has(x) && K(x.name) === K(f.name)); if (b) { used.add(b); order.push(b); } });
      const rest = bats.filter(b => !used.has(b) && b.b > 0); if (rest.length > 3) return null;
      const go = (o, i) => { if (i === rest.length) { const ev = ordSim(inn, o); return ev && val(inn, ev) ? ev : null; } for (let k = 0; k <= o.length; k++) { const r = go(o.slice(0, k).concat([rest[i]], o.slice(k)), i + 1); if (r) return r; } return null; };
      return go(order, 0); };
    const out = [], cov = new Map();
    model.matches.forEach(m => (m.innings || []).forEach(inn => {
      const c = cov.get(m) || { inn: 0, ok: 0 }; c.inn++; cov.set(m, c);
      if (!inn.overSeq || !inn.overSeq.length) return;
      const nb = inn.overSeq.reduce((a, o) => a + o.length, 0), tb = inn.batting.filter(b => !b.placeholder).reduce((a, b) => a + (b.b || 0), 0); if (nb !== tb) return;
      let ev = ordSim(inn, inn.batting.filter(b => !b.placeholder && b.b > 0)); if (!ev || !val(inn, ev)) { ev = rotSim(inn); if (!ev || !val(inn, ev)) ev = fowSim(inn); } if (!ev) return;
      c.ok++; ev.forEach(([b, o, r]) => out.push({ m, team: inn._team, p: ent.get(b) || null, name: b.name, o, r }));
    }));
    return { balls: out, cov };
  }

  // ---------- per-model memo: every heavy result is worked out once per data version, then reused ----------
  const NOMEMO = {};
  const refKey = v => v == null ? '~' : typeof v !== 'object' ? String(v) : v.key != null ? 'k:' + v.key : v.id != null ? 'i:' + v.id : (() => { throw NOMEMO; })();
  // keys are built shallowly (objects stand for themselves by key or id), so no big structure is ever walked
  const argKey = a => a == null || typeof a !== 'object' || a.key != null || a.id != null ? refKey(a) : Array.isArray(a) ? (() => { throw NOMEMO; })() : '{' + Object.keys(a).sort().map(k => k + ':' + refKey(a[k])).join(',') + '}';
  const memo = (name, fn) => function (model, ...args) {
    if (!model || typeof model !== 'object') return fn(model, ...args);
    let k; try { k = name + '|' + args.map(argKey).join('|'); } catch (_) { return fn(model, ...args); }
    const c = model._memo || (model._memo = new Map());
    if (c.has(k)) return c.get(k);
    const v = fn(model, ...args); c.set(k, v); return v;
  };
  aggregate = memo('aggregate', aggregate); records = memo('records', records); pointsTable = memo('pointsTable', pointsTable);
  teamHonours = memo('teamHonours', teamHonours); awards = memo('awards', awards); rankings = memo('rankings', rankings); teamRankings = memo('teamRankings', teamRankings); formTables = memo('formTables', formTables);
  goat = memo('goat', goat); playerScopes = memo('playerScopes', playerScopes); careerMilestones = memo('careerMilestones', careerMilestones);
  allScopes = memo('allScopes', allScopes); scopeBoard = memo('scopeBoard', scopeBoard); milestoneBoard = memo('milestoneBoard', milestoneBoard);
  careerAgg = memo('careerAgg', careerAgg); tourRankings = memo('tourRankings', tourRankings); careerRankings = memo('careerRankings', careerRankings);
  scorecardProfile = memo('scorecardProfile', scorecardProfile); playerInsights = memo('playerInsights', playerInsights);
  dataChecks = memo('dataChecks', dataChecks); milestoneLog = memo('milestoneLog', milestoneLog); posterFeed = memo('posterFeed', posterFeed); ballLog = memo('ballLog', ballLog); weekAwards = memo('weekAwards', weekAwards); weekList = memo('weekList', weekList); matchPreview = memo('matchPreview', matchPreview); careerRecords = memo('careerRecords', careerRecords); tourLeaders = memo('tourLeaders', tourLeaders); timeline = memo('timeline', timeline); playerCabinet = memo('playerCabinet', playerCabinet); teamRankings = memo('teamRankings', teamRankings); playerWinRecord = memo('playerWinRecord', playerWinRecord); recordWatch = memo('recordWatch', recordWatch); matchups = memo('matchups', matchups); seriesTrophies = memo('seriesTrophies', seriesTrophies); ducks = memo('ducks', ducks); playerStreaks = memo('playerStreaks', playerStreaks); teamStreaks = memo('teamStreaks', teamStreaks); headToHead = memo('headToHead', headToHead); threatIndex = memo('threatIndex', threatIndex);

  return { careerNow, rankWeek, ballLog, RANK_MIN, MISS_PCT, formTables, formRank, fmtLabel, leagueOf, DEFAULT_LEAGUES, domLeagues, posterFeed, PSTEP, crossed, seriesTrophies, SERIES_NAMES, TEAM_INACTIVE, TEAM_RANK_FROM, matchups, ducks, playerStreaks, teamStreaks, headToHead, threatIndex, squadOf, THREAT_W, PSTREAKS, teamRankings, teamMatchPoints, TEAM_PTS, playerCabinet, playerWinRecord, legacy, timeline, recordWatch, hofTier, HOF_TIERS, HOF_MIN_MATCHES, tourLeaders, closeMatch, milestoneLog, weekAwards, weekList, featuredWeek, weekStart, matchPreview, dataChecks, impactW, IMPACT_K, playerInsights, combinedRankings, tourRankings, tableHistory, recencyW, DEFAULT_RANKW, impactRatings, scorecardProfile, IMPACT_W, rankSnapshot, rankMove, innsFor, playerCards, LEVELS, DEFAULT_MARKET, DEFAULT_WEIGHTS, playerScopes, careerMilestones, allScopes, scopeBoard, milestoneBoard, FMT_NAME, DEFAULT_FMAP, DEFAULT_STEPS, STAT_LABEL, scopeTitle, hatTricks, ballLabel, build, clubs, teamHonours, aggregate, careerAgg, careerRankings, careerRecords, hasFmt, FMT_CAT, records, partnerships, pointsTable, awards, rankings, goat, streaks, mvpPoints, batMP, bowlMP, keyOf, slug, ballsToOvers, oversToBalls, teamInfo, tourInfo, PARTNERSHIP_FORMATS, TIER };
})();

export { LCL, LCLParser };
