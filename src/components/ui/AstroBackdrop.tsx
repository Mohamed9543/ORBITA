/** Decorative chart lines over the same catalog sky used by the observatory. */
const coordinate = (n: number) => Math.round(n * 1000) / 1000;

export function AstroBackdrop({ variant }: { variant: "banner" | "stage" }) {
  const banner = variant === "banner";
  const cx = banner ? 748 : 450;
  const cy = banner ? 120 : 210;
  const radii = banner ? [45, 82, 120, 160, 205, 252] : [76, 122, 172, 222, 276];
  return (
    <div aria-hidden className={`astro-backdrop astro-backdrop-${variant}`}>
      <svg viewBox="0 0 900 420" preserveAspectRatio="xMidYMid slice" fill="none">
        <g className="astro-chart-lines" vectorEffect="non-scaling-stroke">
          {radii.map((r) => <circle key={r} cx={cx} cy={cy} r={r} />)}
          {Array.from({ length: 72 }, (_, i) => {
            const angle = (i * Math.PI) / 36;
            const r = radii[radii.length - 2];
            const tick = i % 3 === 0 ? 7 : 3;
            return <line key={i} x1={coordinate(cx + Math.cos(angle) * r)} y1={coordinate(cy + Math.sin(angle) * r)} x2={coordinate(cx + Math.cos(angle) * (r + tick))} y2={coordinate(cy + Math.sin(angle) * (r + tick))} />;
          })}
          <path d={`M ${cx - 10} ${cy} h 20 M ${cx} ${cy - 10} v 20`} />
          <ellipse cx={cx} cy={cy} rx={banner ? 210 : 330} ry={banner ? 61 : 108} transform={`rotate(-18 ${cx} ${cy})`} />
        </g>
      </svg>
    </div>
  );
}

export function AstroBanner({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="astro-banner">
      <AstroBackdrop variant="banner" />
      <div className="relative z-10 max-w-2xl px-5 py-7 sm:px-8 sm:py-9">
        <h1 className="font-serif text-3xl leading-tight text-space-fg sm:text-4xl">{title}</h1>
        <div className="mt-2 max-w-xl text-base leading-relaxed text-space-fg/80">{children}</div>
      </div>
    </div>
  );
}
