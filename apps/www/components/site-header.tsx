import { LINKS } from '@/content/site'
import { ArrowDown, BrandSymbol, GitHubIcon } from './icons'
import { navPillClass } from './styles'
import { ThemeToggle } from './theme-toggle'

export function SiteHeader(): React.ReactElement {
  return (
    <header className="flex h-[72px] items-center justify-between gap-5 border-b border-[var(--landing-line-soft)] px-11 max-[850px]:px-7 max-[760px]:h-16 max-[760px]:px-5 max-[540px]:h-auto max-[540px]:min-h-16 max-[540px]:flex-wrap max-[540px]:py-2.5 max-[540px]:[row-gap:8px] max-[600px]:gap-3 max-[360px]:gap-2 max-[360px]:px-3.5">
      <a
        className="fixed top-3 left-3 z-[300] inline-flex h-11 -translate-y-[180%] items-center bg-[var(--landing-ink)] px-4 font-sans text-[13px] leading-none font-medium text-[var(--landing-paper)] transition-transform duration-[180ms] focus-visible:translate-y-0"
        href="#main"
      >
        Skip to content
      </a>
      <a
        className="flex items-center gap-2 bg-[var(--landing-paper)] text-[19px] leading-none font-normal tracking-[-1px] whitespace-nowrap text-[var(--landing-ink)] max-[600px]:text-[17px]"
        href="/#top"
        aria-label="StackNext home"
      >
        <BrandSymbol size={28} />
        <span className="m-0 text-[20px] font-bold tracking-[-0.02em] font-mono max-[600px]:text-[18px]">
          StackNext
        </span>
      </a>

      <nav
        aria-label="Main navigation"
        className="flex shrink-0 items-center gap-3 text-[13px] tracking-[-0.2px] max-[850px]:gap-4 max-[760px]:gap-2 max-[540px]:ml-auto max-[540px]:gap-1.5 max-[360px]:gap-1"
      >
        <ThemeToggle />
        <a
          className={`${navPillClass} max-[540px]:justify-center max-[540px]:gap-[3px] max-[540px]:px-[5px]`}
          href={LINKS.github}
          target="_blank"
          rel="noreferrer"
          aria-label="Star StackNext on GitHub"
        >
          <span
            className="relative grid h-[30px] w-7 place-items-center max-[540px]:size-[18px] [&>*]:[grid-area:1/1]"
            aria-hidden="true"
          >
            <GitHubIcon width={20} height={20} className="max-[540px]:size-[14px]" />
          </span>
          <span className="pr-1 max-[540px]:pr-[3px] max-[540px]:text-[12px]">Star</span>
        </a>
        <a
          className={`${navPillClass} tracking-[-0.15px] max-[760px]:text-[12px] max-[540px]:gap-1`}
          href={LINKS.installation}
          target="_blank"
          rel="noreferrer"
        >
          Install
          <ArrowDown
            width={15}
            height={15}
            className="max-[540px]:size-[13px] max-[360px]:hidden"
            aria-hidden
          />
        </a>
      </nav>
    </header>
  )
}
