// Night stadium under floodlights, drawn in SVG (no stock photo needed)
export default function Stadium() {
  const lights = [90, 330, 870, 1110];
  const crowd = Array.from({ length: 520 }, (_, i) => {
    const row = Math.floor(i / 65), col = i % 65;
    const x = col * 18.6 + (row % 2) * 9 + ((i * 37) % 7);
    const y = 380 + row * 14 + ((i * 13) % 5);
    const c = ['#f5b942', '#2563eb', '#00c896', '#ffffff', '#e11d48', '#94a3b8'][(i * 7 + row) % 6];
    return { x, y, c, o: .25 + ((i * 31) % 50) / 100 };
  });
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#030916" /><stop offset=".55" stopColor="#071426" /><stop offset="1" stopColor="#0b1f3f" /></linearGradient>
        <radialGradient id="flood" cx=".5" cy="0" r="1"><stop offset="0" stopColor="#fff7e0" stopOpacity=".55" /><stop offset=".35" stopColor="#ffe9b0" stopOpacity=".12" /><stop offset="1" stopColor="#ffe9b0" stopOpacity="0" /></radialGradient>
        <radialGradient id="bulb" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#ffffff" /><stop offset=".4" stopColor="#fff3c4" stopOpacity=".9" /><stop offset="1" stopColor="#ffd36b" stopOpacity="0" /></radialGradient>
        <radialGradient id="field" cx=".5" cy=".35" r=".75"><stop offset="0" stopColor="#1f9d62" /><stop offset=".6" stopColor="#0f6b43" /><stop offset="1" stopColor="#063a25" /></radialGradient>
        <pattern id="mow" width="90" height="800" patternUnits="userSpaceOnUse"><rect width="45" height="800" fill="#ffffff" fillOpacity=".045" /></pattern>
        <linearGradient id="stand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d1b33" /><stop offset="1" stopColor="#081224" /></linearGradient>
        <filter id="blur"><feGaussianBlur stdDeviation="18" /></filter>
      </defs>
      <rect width="1200" height="800" fill="url(#sky)" />
      {Array.from({ length: 60 }, (_, i) => <circle key={i} cx={(i * 211) % 1200} cy={(i * 97) % 300} r={(i % 3) * .4 + .4} fill="#fff" opacity={.25 + (i % 5) * .08} />)}
      {/* stands with crowd */}
      <path d="M0 330 Q600 250 1200 330 L1200 520 L0 520 Z" fill="url(#stand)" />
      <g>{crowd.map((d, i) => <rect key={i} x={d.x} y={d.y} width="5" height="6" rx="1.5" fill={d.c} opacity={d.o} />)}</g>
      <path d="M0 330 Q600 250 1200 330" stroke="#2563eb" strokeOpacity=".35" strokeWidth="3" fill="none" />
      {/* floodlight towers and beams */}
      {lights.map((x, i) => (
        <g key={i}>
          <path d={`M${x} 120 L${x - 260 + i * 60} 800 L${x + 260 + i * 60 - 120} 800 Z`} fill="url(#flood)" className="origin-top animate-sweep" style={{ transformOrigin: `${x}px 120px`, animationDelay: `${i * -2.2}s` }} />
          <line x1={x} y1="130" x2={x} y2="380" stroke="#1e293b" strokeWidth="6" />
          <rect x={x - 34} y="96" width="68" height="34" rx="4" fill="#0f172a" stroke="#334155" />
          {[0, 1, 2, 3].map(j => <circle key={j} cx={x - 24 + j * 16} cy="113" r="6" fill="#fffbe8" />)}
          <circle cx={x} cy="113" r="70" fill="url(#bulb)" opacity=".85" filter="url(#blur)" />
        </g>
      ))}
      {/* outfield */}
      <ellipse cx="600" cy="760" rx="820" ry="300" fill="url(#field)" />
      <ellipse cx="600" cy="760" rx="820" ry="300" fill="url(#mow)" />
      <ellipse cx="600" cy="760" rx="760" ry="262" fill="none" stroke="#ffffff" strokeOpacity=".25" strokeWidth="2" />
      <ellipse cx="600" cy="740" rx="330" ry="120" fill="none" stroke="#ffffff" strokeOpacity=".18" strokeWidth="1.5" strokeDasharray="8 10" />
      {/* pitch strip */}
      <path d="M574 600 L626 600 L652 800 L548 800 Z" fill="#c9a86a" opacity=".85" />
      <path d="M568 640 L632 640" stroke="#fff" strokeOpacity=".7" strokeWidth="2" />
      {/* vignette */}
      <rect width="1200" height="800" fill="url(#sky)" opacity=".25" />
    </svg>
  );
}
