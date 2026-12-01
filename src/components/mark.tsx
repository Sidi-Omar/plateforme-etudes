export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#0E4D3C" />
      <g fill="none" stroke="#D4AF37" strokeWidth="5" strokeLinecap="round">
        <path d="M32 10 A22 22 0 0 1 47.6 16.4" />
        <path d="M50.6 24.2 A22 22 0 0 1 50.6 39.8" />
        <path d="M47.6 47.6 A22 22 0 0 1 32 54" />
        <path d="M24.2 50.6 A22 22 0 0 1 13.4 39.8" />
        <path d="M13.4 24.2 A22 22 0 0 1 24.2 13.4" />
      </g>
      <circle cx="32" cy="32" r="12" fill="#0E4D3C" stroke="#D4AF37" strokeWidth="1.5" />
      <text x="32" y="37" textAnchor="middle" fontFamily="serif" fontSize="16" fill="#D4AF37">
        ح
      </text>
    </svg>
  );
}
