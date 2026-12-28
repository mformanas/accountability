/**
 * The waiting sign while data loads (Dec 28): the ink ninja dashes across on speed lines, with a puff of dust.
 * No words on screen; the label is read out by screen readers. It simply goes away when the data arrives.
 */
export function InkLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div className="ink-loader" role="status">
      <span className="visually-hidden">{label}</span>
      <svg viewBox="0 0 320 90" aria-hidden="true" focusable="false">
        <g className="ink-lines">
          {[22, 38, 54, 70].map((y, i) => (
            <rect key={y} x={i * 37} y={y} width={120 - i * 14} height={2.4 - i * 0.3} fill="currentColor" opacity={0.5 - i * 0.08} />
          ))}
        </g>
        <g className="ink-runner">
          <g transform="translate(0 6) scale(0.32) translate(-110 -90)">
            <path className="ink-scarf" d="M398,132 C360,118 320,128 280,120 C250,114 222,118 190,106 C220,128 250,129 280,133 C320,141 362,135 396,143 Z" />
            <path d="M392,144 C360,140 320,143 276,148 C314,152 350,157 386,160 Z" fill="currentColor" opacity="0.85" />
            <g className="ink-legA">
              <path d="M326,196 C346,198 364,204 374,212 C370,226 362,236 356,250 C351,238 351,228 354,221 C344,217 330,215 316,210 Z" fill="currentColor" />
              <path d="M332,204 C312,214 296,222 280,227 C266,231 250,235 234,233 C249,226 264,220 275,214 C291,206 305,198 318,193 Z" fill="currentColor" />
            </g>
            <g className="ink-legB">
              <path d="M326,196 C341,206 351,218 357,228 C365,234 375,238 388,240 C374,243 361,243 350,239 C343,229 333,219 316,210 Z" fill="currentColor" />
              <path d="M332,204 C319,218 307,231 297,241 C291,247 284,251 274,253 C279,243 285,234 291,226 C299,214 307,204 318,193 Z" fill="currentColor" />
            </g>
            <path d="M404,146 C392,170 362,192 334,208 C300,214 250,200 200,186 C170,178 140,176 104,172 C146,160 190,158 230,156 C280,154 330,140 360,124 C378,114 396,116 404,128 Z" fill="currentColor" />
            <path d="M400,130 C370,120 330,115 282,118 C320,127 356,138 394,147 Z" fill="currentColor" />
            <circle cx="418" cy="124" r="16" fill="currentColor" />
            <path d="M412,110 C394,96 368,95 346,102 C368,106 386,113 402,123 Z" fill="currentColor" />
          </g>
          {[0, 1, 2, 3, 4].map((i) => (
            <circle key={i} className="ink-dust" style={{ animationDelay: `${i * 0.09}s` }} cx={-6 - i * 9} cy={78 - (i % 2) * 4} r={2.6 - i * 0.35} fill="currentColor" />
          ))}
        </g>
      </svg>
    </div>
  );
}
