import { LINKS } from '@/content/site'
import { BackToTop } from './back-to-top'
import { ArrowUpRight } from './icons'

const COLUMNS = [
  {
    label: 'Explore',
    links: [
      { label: 'Dashboard', href: LINKS.dashboard, external: true },
      { label: 'Local setup', href: LINKS.installation, external: true },
      { label: 'FAQ', href: '/#faq', external: false },
    ],
  },
  {
    label: 'Build',
    links: [
      { label: 'Quickstart', href: LINKS.quickstart, external: true },
      { label: 'CLI reference', href: LINKS.cli, external: true },
      { label: 'GitHub', href: LINKS.github, external: true },
    ],
  },
  {
    label: 'Legal',
    links: [
      { label: 'Privacy', href: LINKS.privacy, external: false },
      { label: 'License', href: LINKS.license, external: false },
      { label: 'Limitations', href: LINKS.limitations, external: false },
    ],
  },
] as const

const FOOTER_LINK =
  'inline-flex min-h-9 items-center gap-[5px] text-[13px] transition-colors duration-150 hover:text-[var(--landing-accent)] hover:underline hover:underline-offset-4 max-[760px]:min-h-11 motion-reduce:transition-none'

export function SiteFooter(): React.ReactElement {
  return (
    <footer className="block bg-[var(--landing-paper)] px-11 pt-12 pb-7 text-[12px] text-[var(--landing-ink)] [container-type:inline-size] [box-shadow:inset_0_1px_0_#ffffff,0_-1px_3px_rgba(23,33,58,0.01),0_-10px_32px_rgba(23,33,58,0.01)] dark:[box-shadow:inset_0_1px_0_var(--landing-line),0_-1px_3px_rgba(0,0,0,0.01),0_-10px_32px_rgba(0,0,0,0.01)] max-[760px]:px-5 max-[760px]:pt-8 max-[760px]:pb-5">
      <div className="flex items-start justify-between gap-10 max-[760px]:flex-col max-[760px]:gap-6">
        <div>
          <p className="m-0 mb-3 text-2xl leading-[1.3] font-medium tracking-[-0.6px] max-[760px]:text-[22px]">
            For local Next.js debugging.
          </p>
          <p className="m-0 text-sm leading-[1.6] text-[var(--landing-muted)] dark:text-[var(--landing-faint)]">
            Traces, queries, and errors stay on your machine.
          </p>
        </div>
        <nav aria-label="Footer navigation" className="flex gap-16 max-[760px]:w-full max-[760px]:gap-6">
          {COLUMNS.map((column) => (
            <div key={column.label} className="flex flex-col items-start max-[760px]:flex-1">
              <span className="mb-2 text-xs text-[var(--landing-faint)]">{column.label}</span>
              {column.links.map((link) => (
                <a
                  className={FOOTER_LINK}
                  href={link.href}
                  key={link.label}
                  target={link.external ? '_blank' : undefined}
                  rel={link.external ? 'noreferrer' : undefined}
                >
                  {link.label}
                  {link.external && <ArrowUpRight width={12} height={12} aria-hidden />}
                </a>
              ))}
            </div>
          ))}
        </nav>
      </div>

      <div
        className="relative py-24 pb-9 text-center text-[clamp(40px,16cqw,148px)] leading-[1.15] font-bold tracking-[-0.055em] whitespace-nowrap text-[var(--landing-ink)] select-none font-mono [text-shadow:0_1px_1px_rgba(23,33,58,0.04),0_4px_10px_rgba(23,33,58,0.016)] dark:[text-shadow:none] max-[760px]:py-[68px] max-[760px]:pb-7 [&_[data-letter]]:inline-block"
        role="img"
        aria-label="StackNext"
      >
        <span aria-hidden="true">
          {Array.from('StackNext').map((letter, index) => (
            <span data-letter key={index}>
              {letter}
            </span>
          ))}
        </span>
      </div>

      <div className="flex items-center justify-between gap-6 border-t border-[#23232314] pt-6 text-xs leading-[1.5] font-normal text-[var(--landing-faint)] max-[760px]:flex-wrap max-[760px]:gap-3">
        <div className="flex flex-col gap-0.5 max-[760px]:w-full">
          <span>MIT licensed · Contributions welcome</span>
          <span>© {new Date().getFullYear()} StackNext contributors</span>
        </div>
        <BackToTop />
      </div>
    </footer>
  )
}
