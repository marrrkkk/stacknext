'use client'

export function BackToTop(): React.ReactElement {
  return (
    <button
      className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[9px] border border-[#2323231a] bg-[var(--landing-paper)] text-[#525252] shadow-[0_1px_2px_rgba(23,33,58,0.03),0_3px_8px_rgba(23,33,58,0.016)] transition-transform duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#f7f8fa] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[var(--landing-accent)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100"
      type="button"
      aria-label="Back to top"
      title="Back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
    >
      <svg
        viewBox="0 0 24 24"
        width={17}
        height={17}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="opacity-70"
        aria-hidden="true"
      >
        <path d="M12 19V5m-6 6 6-6 6 6" />
      </svg>
    </button>
  )
}
