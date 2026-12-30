/** Waiting requests as a stack of sheets. It stops growing at five; the number next to it is exact. */
export function PaperStack({ count }: { count: number }) {
  const sheets = Math.min(Math.max(count, 1), 5);
  return (
    <svg className={'paper-stack' + (count ? '' : ' empty')} viewBox="-10 0 420 300" aria-hidden="true">
      {Array.from({ length: sheets }, (_, i) => (
        <g key={i} transform={`translate(10 ${130 - i * 32})`}>
          <g className={i === sheets - 1 ? 'sheet top' : 'sheet'}>
            <path className="sheet-edge" d="M0 71 180 0 386 67v8L205 151 0 80Z" />
            <g transform="matrix(1 .33 -1 .4 180 0)">
              <rect className="sheet-face" width="206" height="180" rx="8" />
              <path
                className="sheet-ink"
                d="M14 14h178v152H14zM30 30h146v34H30M30 86h146M30 140h146M88 98h88M88 111h60"
              />
              <circle className="sheet-ink" cx="52" cy="112" r="17" />
              <path className="sheet-ink" d="m45 112 5 5 10-11" />
            </g>
          </g>
        </g>
      ))}
    </svg>
  );
}
