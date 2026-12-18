// Keep the frame in screen space, so looking around never tilts the instruments.
export function Cockpit() {
  return (
    <div className="port" aria-hidden="true">
      <svg viewBox="0 0 1200 700" preserveAspectRatio="none">
        <defs>
          <linearGradient id="ds-frame" x2="0" y2="1">
            <stop stopColor="#102d40" />
            <stop offset=".35" stopColor="#020f1d" />
            <stop offset=".82" stopColor="#132d42" />
            <stop offset="1" stopColor="#020914" />
          </linearGradient>
          <linearGradient id="ds-metal" x2="0" y2="1">
            <stop stopColor="#466f7a" />
            <stop offset=".07" stopColor="#102b43" />
            <stop offset=".5" stopColor="#071725" />
            <stop offset=".85" stopColor="#091421" />
            <stop offset="1" stopColor="#010811" />
          </linearGradient>
          <path
            id="ds-seal"
            d="M-8 296 Q12 77 208 41 Q600 -8 992 41 Q1188 77 1208 296 L1208 449 Q1193 609 1042 627 L840 661 H360 L158 627 Q7 609 -8 449Z"
          />
          <g id="ds-side">
            <path
              d="M0 570 L167 601 232 669H0"
              fill="url(#ds-metal)"
              stroke="#548e98"
              strokeWidth="3"
            />
            <path d="M0 598 L147 623 169 646H0" fill="#020b15" />
            {Array.from({ length: 9 }, (_, i) => (
              <path
                key={i}
                stroke="#3b7582"
                strokeWidth="4"
                d={`M${14 + i * 14} ${606 + i * 2.3} l5 15`}
              />
            ))}
            <path
              d="M224 700L296 624L376 612L434 669H493L451 703"
              fill="url(#ds-metal)"
              stroke="#1c4960"
              strokeWidth="4"
            />
            <path d="M289 654L308 635L365 628L383 649Z" fill="#020d1d" />
            {Array.from({ length: 6 }, (_, i) => (
              <path
                key={i}
                stroke={i < 5 ? "#37e6da" : "#feaa48"}
                strokeWidth="6"
                d={`M${313 + i * 10} ${640 - i}l-3 8`}
              />
            ))}
            <path
              d="M232 40 Q123 52 69 125"
              fill="none"
              stroke="#80ffff"
              strokeWidth="3"
            />
          </g>
        </defs>
        <path
          fillRule="evenodd"
          fill="url(#ds-frame)"
          d="M-20 -20H1220V720H-20Z M-8 296 Q12 77 208 41 Q600 -8 992 41 Q1188 77 1208 296 L1208 449 Q1193 609 1042 627 L840 661 H360 L158 627 Q7 609 -8 449Z"
        />
        <use href="#ds-seal" fill="none" stroke="#020c14" strokeWidth="19" />
        <use href="#ds-seal" fill="none" stroke="#496e81" strokeWidth="5" />
        <use href="#ds-seal" fill="none" stroke="#7ddee4" strokeWidth="1.2" />
        <use href="#ds-side" />
        <use href="#ds-side" transform="translate(1200 0) scale(-1 1)" />
        <path
          d="M384 700L452 634L499 627H701L748 634L816 700"
          fill="url(#ds-metal)"
          stroke="#285062"
          strokeWidth="4"
        />
        <path d="M476 635H724" stroke="#61d6dd" strokeWidth="2" />
      </svg>
      <div className="sight">
        <i />
        <i />
      </div>
    </div>
  );
}
