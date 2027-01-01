/**
 * The waiting sign while data loads (Dec 29, his direction): three quick comic panels on a halftone ground, looping:
 * the ink ninja running in place, a rider biking flat out, and a sea monster swimming. Speed lines and dots in the
 * comic style; no words on screen (screen readers hear what is loading). It simply goes away when the data arrives.
 */
const INK = "currentColor";

function Ninja() {
  return (
    <g transform="translate(160 48) scale(0.34) translate(-330 -175)">
      <path className="il-scarf" d="M398,132 C360,118 320,128 280,120 C250,114 222,118 190,106 C220,128 250,129 280,133 C320,141 362,135 396,143 Z" />
      <path d="M392,144 C360,140 320,143 276,148 C314,152 350,157 386,160 Z" fill={INK} opacity="0.85" />
      <g className="il-legA">
        <path d="M326,196 C346,198 364,204 374,212 C370,226 362,236 356,250 C351,238 351,228 354,221 C344,217 330,215 316,210 Z" fill={INK} />
        <path d="M332,204 C312,214 296,222 280,227 C266,231 250,235 234,233 C249,226 264,220 275,214 C291,206 305,198 318,193 Z" fill={INK} />
      </g>
      <g className="il-legB">
        <path d="M326,196 C341,206 351,218 357,228 C365,234 375,238 388,240 C374,243 361,243 350,239 C343,229 333,219 316,210 Z" fill={INK} />
        <path d="M332,204 C319,218 307,231 297,241 C291,247 284,251 274,253 C279,243 285,234 291,226 C299,214 307,204 318,193 Z" fill={INK} />
      </g>
      <path d="M404,146 C392,170 362,192 334,208 C300,214 250,200 200,186 C170,178 140,176 104,172 C146,160 190,158 230,156 C280,154 330,140 360,124 C378,114 396,116 404,128 Z" fill={INK} />
      <path d="M400,130 C370,120 330,115 282,118 C320,127 356,138 394,147 Z" fill={INK} />
      <circle cx="418" cy="124" r="16" fill={INK} />
      <path d="M412,110 C394,96 368,95 346,102 C368,106 386,113 402,123 Z" fill={INK} />
    </g>
  );
}

function Wheel({ cx }: { cx: number }) {
  return (
    <g transform={`translate(${cx} 66)`}>
      <circle r="15" fill="none" stroke={INK} strokeWidth="3.5" />
      <g className="il-spin">
        {[0, 45, 90, 135].map((a) => (
          <path key={a} d="M-13,0 L13,0" stroke={INK} strokeWidth="1.4" transform={`rotate(${a})`} />
        ))}
      </g>
      <circle r="2.5" fill={INK} />
    </g>
  );
}

function Rider() {
  return (
    <g className="il-bob">
      <Wheel cx={134} />
      <Wheel cx={186} />
      <path d="M134,66 L152,46 L176,46 L186,66 M152,46 L160,66 L176,46" fill="none" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      {/* the rider: one swept ink shape tucked low over the bars, a scarf streaming back */}
      <path d="M150,44 C146,32 156,22 172,24 C182,25 190,30 192,36 C184,36 176,38 170,42 C164,46 158,48 150,44 Z" fill={INK} />
      <path d="M170,40 C176,48 172,56 162,62 L158,58 C164,54 166,48 162,42 Z" fill={INK} />
      <circle cx="194" cy="28" r="7" fill={INK} />
      <path className="il-scarf" d="M190,26 C176,20 162,24 146,18 C158,28 172,28 188,31 Z" />
    </g>
  );
}

function Monster() {
  return (
    <g>
      <g className="il-sway">
        <path d="M110,74 C130,70 150,58 166,38 C176,26 192,18 206,22 C218,26 220,40 210,46 C202,50 194,44 198,38 C188,38 180,46 174,58 C168,68 170,74 176,78 Z" fill={INK} />
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={i} cx={168 + i * 9} cy={34 - Math.sin((i / 4) * Math.PI) * 10 + i * 2} r="2.2" fill="var(--m-paper, #fff8ee)" stroke={INK} strokeWidth="1" />
        ))}
      </g>
      <g className="il-ripples" fill="none" stroke={INK} strokeWidth="2">
        {[0, 1, 2].map((i) => (
          <ellipse key={i} className="il-ripple" style={{ animationDelay: `${i * 0.25}s` }} cx="150" cy="78" rx="34" ry="5" />
        ))}
      </g>
    </g>
  );
}

/** `id` keeps the drawing's own names apart when two are on a page (one of them out of sight). */
export function InkLoader({ label = "Loading", id = "il" }: { label?: string; id?: string }) {
  return (
    <div className="ink-loader" role="status">
      <span className="visually-hidden">{label}</span>
      <svg viewBox="0 0 320 90" aria-hidden="true" focusable="false">
        <defs>
          <pattern id={`${id}-dots`} width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="1.1" fill="currentColor" opacity="0.28" />
          </pattern>
          <clipPath id={`${id}-panel`}>
            <path d="M24,6 L300,0 L296,86 L20,90 Z" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${id}-panel)`}>
          <rect x="0" y="0" width="320" height="90" fill={`url(#${id}-dots)`} />
          <g className="il-lines">
            {[18, 30, 44, 58, 72].map((y, i) => (
              <rect key={y} x={i * 23} y={y} width={90 - i * 9} height={2.2 - i * 0.25} fill="currentColor" opacity={0.55 - i * 0.07} />
            ))}
          </g>
          <g className="il-scene il-s1">
            <Ninja />
          </g>
          <g className="il-scene il-s2">
            <Rider />
          </g>
          <g className="il-scene il-s3">
            <Monster />
          </g>
        </g>
        <path d="M24,6 L300,0 L296,86 L20,90 Z" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
    </div>
  );
}
