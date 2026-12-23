export function VaultLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 text-xl font-semibold tracking-tight">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
          <rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="var(--vault-mark, #103339)" />
          <path d="M8.5 9.5h4l3.5 9 3.5-9h4L17.6 23h-3.2z" fill="var(--vault-cutout, #f5f4ee)" />
          <circle cx="16" cy="9.6" r="1.6" fill="#dac276" />
        </svg>
      {!compact && "RecoverIQ"}
    </span>
  );
}
