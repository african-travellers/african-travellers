// Brand mark: the African Travellers logo artwork (public/logo.jpg).
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.jpg"
      alt="African Travellers"
      width={size}
      height={size}
      className="rounded-xl object-cover"
      style={{ width: size, height: size }}
    />
  );
}

// SVG recreation of the artwork — kept for contexts where a transparent
// vector mark works better than the photo asset.
export function LogoMarkSvg({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <clipPath id="at-africa">
          <path d="M36 8 L47 4 L57 9 L68 7 L76 13 L73 22 L80 29 L75 38 L67 41 L65 51 L59 58 L57 68 L52 80 L47 93 L42 83 L39 71 L33 62 L27 52 L23 41 L27 31 L22 21 L30 14 Z" />
        </clipPath>
      </defs>
      {/* sunset disc */}
      <circle cx="56" cy="42" r="34" fill="#E8542F" />
      <circle cx="58" cy="46" r="22" fill="#F5A623" />
      <circle cx="58" cy="46" r="14" fill="#FFD93B" />
      {/* Africa silhouette */}
      <path
        d="M36 8 L47 4 L57 9 L68 7 L76 13 L73 22 L80 29 L75 38 L67 41 L65 51 L59 58 L57 68 L52 80 L47 93 L42 83 L39 71 L33 62 L27 52 L23 41 L27 31 L22 21 L30 14 Z"
        fill="#171412"
      />
      {/* sunset showing through the continent */}
      <g clipPath="url(#at-africa)">
        <circle cx="58" cy="40" r="18" fill="#F5A623" opacity="0.9" />
        <circle cx="58" cy="40" r="11" fill="#FFD93B" />
        {/* acacia tree */}
        <path
          d="M50 62 L52 44 L54 62 Z M52 46 L40 40 L46 38 L52 42 L58 36 L66 40 L52 46 Z"
          fill="#171412"
        />
        <path
          d="M38 41 Q52 30 68 40 L66 36 Q52 27 40 37 Z"
          fill="#171412"
        />
        {/* ground waves */}
        <path d="M34 66 Q52 60 74 66 L74 72 Q52 66 34 72 Z" fill="#D97A1F" />
        <path d="M34 73 Q52 68 74 73 L74 78 Q52 73 34 78 Z" fill="#2A7F79" />
      </g>
      {/* bird */}
      <path
        d="M78 14 q3 -3 6 0 q-3 -1 -6 0 M84 14 q3 -3 6 0 q-3 -1 -6 0"
        stroke="#171412"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />
      {/* stars */}
      <path d="M20 12 l1.4 3 3 1.4 -3 1.4 -1.4 3 -1.4 -3 -3 -1.4 3 -1.4 Z" fill="#E8542F" />
      <path d="M88 60 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1 -2.2 -2.2 -1 2.2 -1 Z" fill="#F5A623" />
    </svg>
  );
}

export function LogoLockup({
  size = 40,
  dark = false,
}: {
  size?: number;
  dark?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="leading-tight">
        <span
          className={`block text-lg font-bold tracking-tight ${dark ? "text-white" : "text-brand-700"}`}
        >
          African Travellers
        </span>
        <span
          className={`block text-[10px] font-medium tracking-widest uppercase ${dark ? "text-stone-300" : "text-stone-400"}`}
        >
          Corporate Travel OS
        </span>
      </span>
    </span>
  );
}
