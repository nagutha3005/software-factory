/** Simple inline drawing for the home page. No external images. */
export function PowerSupplyDrawing({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 320 300" role="img" aria-label={label}>
      <rect x="0" y="132" width="320" height="36" fill="#5d738a" />
      <rect x="0" y="142" width="320" height="16" fill="#44586d" />
      <rect x="70" y="20" width="180" height="260" rx="10" fill="#e7ecf1" />
      <rect x="88" y="34" width="144" height="34" rx="4" fill="#2b4562" />
      <g fill="#cfd8e1">
        {[108, 142, 178, 212].map((x) => (
          <circle key={x} cx={x} cy="51" r="8" />
        ))}
      </g>
      <g stroke="#9fb0c0" strokeWidth="5" strokeLinecap="round">
        <path d="M92 92h136" />
        <path d="M92 106h136" />
        <path d="M92 120h136" />
      </g>
      <rect x="88" y="142" width="144" height="70" rx="4" fill="#ffffff" />
      <text x="100" y="172" fontSize="22" fontWeight="700" fill="#0f2338">
        EX 480.48
      </text>
      <text x="100" y="196" fontSize="14" fill="#44586d">
        DC 48 V · 480 W
      </text>
      <circle cx="100" cy="228" r="6" fill="#f2a900" />
      <text x="114" y="233" fontSize="13" fill="#2b4562">
        DC OK
      </text>
      <rect x="88" y="246" width="144" height="22" rx="4" fill="#2b4562" />
    </svg>
  );
}
