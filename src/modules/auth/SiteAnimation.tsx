import './site-animation.css';

/** A building cut open like a doll's house: masonry on top, wiring in the middle, plumbing below.
    Every movement repeats within 6 seconds, so the loop has no visible start or end. */
const SKIN = '#c98e68', DARK = '#3d3b3c', MAROON = '#7a2a32', GOLD = '#957859';

type Tool = 'brick' | 'wire' | 'wrench' | 'none';
function Worker({ x, y, flip, delay = 0, tool = 'none', vest = '#e8862c' }: { x: number; y: number; flip?: boolean; delay?: number; tool?: Tool; vest?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
      <ellipse cx="4" cy="0" rx="30" ry="5" fill="#000" opacity=".12" />
      <path d="M-13 -46 L-15 -3 L-4 -3 L0 -36 L5 -3 L17 -3 L13 -46 Z" fill={DARK} />
      <rect x="-19" y="-5" width="17" height="6" rx="3" fill="#222" /><rect x="3" y="-5" width="18" height="6" rx="3" fill="#222" />
      <g className="sa-body" style={{ animationDelay: `${delay}s` }}>
        <rect x="-17" y="-88" width="34" height="45" rx="10" fill={vest} />
        <path d="M-17 -64 H17 M-17 -55 H17" stroke="#fff3c4" strokeWidth="4" />
        <circle cx="1" cy="-100" r="13" fill={SKIN} /><circle cx="8" cy="-101" r="1.8" fill={DARK} />
        <path d="M-15 -103 A16 16 0 0 1 17 -103 Z" fill="#f6b92b" /><rect x="-17" y="-105" width="38" height="4" rx="2" fill="#e0a215" />
        <g transform="translate(4 -79)">
          <g className={tool === 'wrench' ? 'sa-twist' : 'sa-reach'} style={{ animationDelay: `${delay}s` }}>
            <path d="M0 0 L17 14 L36 5" fill="none" stroke={vest} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="38" cy="4" r="6" fill={SKIN} />
            {tool === 'brick' && <rect x="33" y="-7" width="24" height="11" rx="1.5" fill="#b5533c" />}
            {tool === 'wire' && <path d="M38 4 q14 -6 26 2" fill="none" stroke="#d93a32" strokeWidth="3.5" strokeLinecap="round" />}
            {tool === 'wrench' && <path d="M38 4 L58 -10 m-3 -5 a8 8 0 1 0 10 9" fill="none" stroke="#6b7178" strokeWidth="5" strokeLinecap="round" />}
          </g>
        </g>
      </g>
    </g>
  );
}

const Tag = ({ y, text }: { y: number; text: string }) => (
  <g transform={`translate(84 ${y})`}>
    <rect width="112" height="22" rx="11" fill={MAROON} />
    <text x="56" y="15" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="700" letterSpacing="1">{text}</text>
  </g>
);

const Bricks = ({ x, y, cols, rows }: { x: number; y: number; cols: number; rows: number }) => (
  <g>{Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => <rect key={`${r}-${c}`} x={x + c * 30 + (r % 2) * 15} y={y - (r + 1) * 14} width="28" height="12" rx="1.5" fill={(r + c) % 3 ? '#b5533c' : '#c4654b'} />))}</g>
);

export function SiteAnimation() {
  return (
    <svg viewBox="0 0 720 720" className="sa h-full w-full" role="img" aria-label="Construction site: masonry, electrical wiring and plumbing work in progress">
      {/* platform */}
      <ellipse cx="370" cy="668" rx="330" ry="34" fill="#000" opacity=".05" />
      <path d="M40 640 H650 L690 612 V628 L650 662 H40 Z" fill="#b9b4ae" /><path d="M40 640 L80 612 H690 L650 640 Z" fill="#dcd8d3" />

      {/* building: side wall, room walls, slabs, columns */}
      <path d="M540 280 L584 250 V600 L540 632 Z" fill="#a9a39d" />
      <rect x="86" y="454" width="454" height="178" fill="#eef1f3" /><rect x="86" y="284" width="454" height="156" fill="#f6efe6" />
      {[[270, 'top'], [440, 'mid'], [632, 'base']].map(([y, k]) => (
        <g key={k}>
          {k !== 'top' ? null : <path d="M86 270 L130 240 H584 L540 270 Z" fill="#cfcac4" />}
          <rect x="80" y={y as number} width="466" height="16" fill="#8d8781" /><path d={`M546 ${y} l44 -30 v16 l-44 30 z`} fill="#6f6a65" />
        </g>
      ))}
      {[86, 312, 528].map((x) => <rect key={x} x={x} y="286" width="12" height="346" fill="#9a948e" />)}

      {/* top deck: new columns, brick wall being built */}
      {[100, 250, 400, 520].map((x) => <g key={x}><rect x={x} y="196" width="12" height="74" fill="#b3ada7" /><path d={`M${x + 3} 196 v-18 M${x + 9} 196 v-24`} stroke="#6b7178" strokeWidth="2" /></g>)}
      <Bricks x={112} y={270} cols={4} rows={3} />
      <g>{[0, 1, 2, 3].map((c) => <rect key={c} className="sa-lay" style={{ animationDelay: `${c * 1.1}s` }} x={127 + c * 30} y="214" width="28" height="12" rx="1.5" fill="#c4654b" />)}</g>
      <Worker x={275} y={270} flip tool="brick" />
      <Worker x={372} y={270} delay={-0.7} vest="#d9a514" />

      {/* crane with steel rods */}
      <g>
        <path d="M622 640 V96 M650 640 V96" stroke={MAROON} strokeWidth="6" />
        <path d={Array.from({ length: 17 }, (_, i) => `M622 ${640 - i * 32} L650 ${608 - i * 32} M650 ${640 - i * 32} L622 ${608 - i * 32}`).join(' ')} stroke={MAROON} strokeWidth="2.5" />
        <path d="M300 96 H700 M300 82 H690 L636 40 Z M636 40 V96" fill="none" stroke={MAROON} strokeWidth="5" strokeLinejoin="round" />
        <rect x="664" y="98" width="36" height="26" rx="3" fill={DARK} /><rect x="614" y="98" width="46" height="36" rx="5" fill="#f6b92b" /><rect x="620" y="105" width="20" height="16" fill="#cfe6f5" />
        <g transform="translate(456 96)">
          <rect x="-12" y="-3" width="24" height="12" rx="3" fill={DARK} />
          <line className="sa-cable" y1="6" y2="76" stroke={DARK} strokeWidth="2.5" />
          <g className="sa-load"><path d="M0 76 L-42 102 M0 76 L42 102" stroke={DARK} strokeWidth="2" />{[0, 1, 2].map((i) => <rect key={i} x="-58" y={101 + i * 7} width="116" height="5" rx="2.5" fill="#6b7178" />)}</g>
        </g>
      </g>

      {/* middle floor: wiring */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
        <path d="M152 344 V310 H292 M152 352 V318 H232 V392 H292" stroke="#d9d2c8" strokeWidth="10" />
        <path className="sa-flow" d="M152 344 V310 H292 V340" stroke="#d93a32" />
        <path className="sa-flow" d="M158 344 V316 H232 V392 H292" stroke="#2a6fd6" />
        <path className="sa-flow" d="M146 344 V302 H360 V336" stroke="#e0a215" />
      </g>
      <rect x="126" y="342" width="54" height="66" rx="5" fill="#c7ccd1" stroke="#6b7178" strokeWidth="3" />
      {[0, 1, 2].map((i) => <g key={i}><rect x={134 + i * 14} y="356" width="10" height="22" rx="2" fill={DARK} /><circle className="sa-blink" style={{ animationDelay: `${i * 0.5}s` }} cx={139 + i * 14} cy="394" r="3.5" fill="#1f9d63" /></g>)}
      {[[292, 340], [360, 336]].map(([x, y]) => <g key={x}><rect x={x - 11} y={y} width="22" height="26" rx="4" fill="#fff" stroke="#8d8781" strokeWidth="2.5" /><rect x={x - 4} y={y + 7} width="8" height="12" rx="2" fill="#8d8781" /></g>)}
      <line x1="430" y1="286" x2="430" y2="308" stroke={DARK} strokeWidth="2.5" /><circle className="sa-glow" cx="430" cy="318" r="30" fill="#ffd34d" /><circle cx="430" cy="318" r="11" fill="#ffe58a" stroke={GOLD} strokeWidth="2" />
      <Worker x={230} y={440} flip tool="wire" delay={-0.4} />
      <path d="M430 440 L448 372 M478 440 L460 372 M436 418 H472 M441 398 H467" stroke={GOLD} strokeWidth="5" fill="none" />
      <Worker x={454} y={398} flip tool="wire" delay={-1.1} vest="#d9a514" />
      <g transform="translate(372 356)"><path className="sa-spark" d="M0 -10 V-4 M0 10 V4 M-10 0 H-4 M10 0 H4 M-7 -7 L-3 -3 M7 7 L3 3" stroke="#f6b92b" strokeWidth="3" strokeLinecap="round" /></g>

      {/* ground floor: plumbing */}
      <g fill="none" strokeLinejoin="round">
        <path d="M98 482 H300 V556 H392 M200 482 V602 H312" stroke="#aeb6bd" strokeWidth="15" />
        <path className="sa-flow" d="M98 482 H300 V556 H392 M200 482 V602 H312" stroke="#2a8ee0" strokeWidth="5" />
      </g>
      {[[200, 482], [300, 482], [300, 556], [200, 602]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="11" fill="#7f8890" />)}
      <rect x="404" y="478" width="66" height="44" rx="4" fill="#cfe6f5" stroke="#9fb4c4" strokeWidth="3" />
      <path d="M392 556 V540 H424 V548" fill="none" stroke="#6b7178" strokeWidth="7" strokeLinecap="round" />
      {[0, 1, 2].map((i) => <circle key={i} className="sa-drop" style={{ animationDelay: `${i * 0.5}s` }} cx="424" cy="552" r="3.5" fill="#2a8ee0" />)}
      <path d="M398 570 H452 C450 590 440 596 425 596 C410 596 400 590 398 570 Z" fill="#fff" stroke="#9aa3ab" strokeWidth="3" /><rect x="418" y="595" width="14" height="37" fill="#fff" stroke="#9aa3ab" strokeWidth="3" />
      <Worker x={142} y={632} tool="wrench" />
      <Worker x={502} y={632} flip tool="wrench" delay={-0.6} vest="#d9a514" />

      {/* outside: material stack and a worker bringing cement */}
      <g fill="#cbb89c" stroke="#a58f6e" strokeWidth="2">{[[52, 616], [96, 616], [74, 594]].map(([x, y]) => <rect key={x} x={x - 8} y={y} width="46" height="24" rx="8" />)}</g>
      <g className="sa-walk">
        <Worker x={232} y={706} />
        <path d="M262 672 h50 l-10 22 h-30 z" fill={MAROON} /><path d="M268 672 q18 -18 38 0 z" fill="#b9b4ae" /><circle cx="296" cy="700" r="8" fill={DARK} />
      </g>

      <Tag y={267} text="CONSTRUCTION" />
      <Tag y={437} text="WIRING" />
      <Tag y={641} text="PLUMBING" />
    </svg>
  );
}
