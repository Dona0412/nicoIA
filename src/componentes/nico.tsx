/** Nico, el carpincho que ama los libros (el mismo dibujo del prototipo). */
export function Nico({ hablando = false, className = "" }: { hablando?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={className}>
      <ellipse cx="60" cy="112" rx="40" ry="5" fill="#9FD3EE" />
      <ellipse cx="60" cy="88" rx="46" ry="27" fill="#A9693A" />
      <path d="M58 14c6-9 16-8 18-2-7 0-12 2-18 2z" fill="#22A355" />
      <circle cx="31" cy="27" r="9" fill="#7A4723" />
      <circle cx="89" cy="27" r="9" fill="#7A4723" />
      <rect x="20" y="20" width="80" height="66" rx="31" fill="#A9693A" />
      <ellipse cx="60" cy="69" rx="25" ry="15" fill="#C88E5B" />
      <circle cx="43" cy="49" r="6" fill="#1E2B45" />
      <circle cx="77" cy="49" r="6" fill="#1E2B45" />
      <circle cx="45" cy="47" r="2" fill="#fff" />
      <circle cx="79" cy="47" r="2" fill="#fff" />
      <circle cx="30" cy="62" r="6" fill="#FF6B4A" opacity=".35" />
      <circle cx="90" cy="62" r="6" fill="#FF6B4A" opacity=".35" />
      <ellipse cx="53" cy="63" rx="3" ry="2.2" fill="#5A3318" />
      <ellipse cx="67" cy="63" rx="3" ry="2.2" fill="#5A3318" />
      {hablando ? (
        <ellipse cx="60" cy="76" rx="6" ry="5" fill="#5A3318" className="animate-pulse" />
      ) : (
        <path d="M52 74q8 6 16 0" stroke="#5A3318" strokeWidth="3" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}
