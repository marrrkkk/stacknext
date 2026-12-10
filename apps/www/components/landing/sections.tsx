import type { ReactNode } from 'react'
import { LINKS } from '@/content/site'
import dynamic from 'next/dynamic'
import { ArrowUpRight } from '../icons'
import { InstallCommand } from '../install-command'
import { SetupPrompt } from '../setup-prompt'
import { landingSectionClass } from '../styles'
import { FaqAccordion } from './faq-accordion'

const DashboardPreview = dynamic(() =>
  import('./dashboard-preview').then((module) => module.DashboardPreview),
)

function ActivityIcon(props: React.SVGProps<SVGSVGElement>): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3 12h4l3-7 4 14 3-7h4" />
    </svg>
  )
}

function LayersIcon(props: React.SVGProps<SVGSVGElement>): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
    </svg>
  )
}

function SlidersIcon(props: React.SVGProps<SVGSVGElement>): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M4 6h16M4 12h16M4 18h16M9 4v4M16 10v4M7 16v4" />
    </svg>
  )
}

function ExternalLink({
  href,
  className,
  children,
}: {
  href: string
  className?: string
  children: ReactNode
}): React.ReactElement {
  return (
    <a className={className} href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

/* --------------------------------------------------------------------- hero */

export function Hero(): React.ReactElement {
  return (
    <section
      className="px-11 pt-[76px] pb-16 max-[850px]:px-7 max-[850px]:pt-[55px] max-[850px]:pb-[55px] max-[760px]:px-5 max-[760px]:pt-6 max-[760px]:pb-9 max-[360px]:px-4 max-[360px]:pt-5 max-[360px]:pb-[30px]"
      id="top"
    >
      <div className="grid grid-cols-1 items-center">
        <div className="relative z-[1] mx-auto w-full max-w-[760px] min-w-0 text-center">
          <h1 className="m-0 mb-4 font-bold text-[clamp(48px,5vw,72px)] leading-[1.12] tracking-[-0.03em] whitespace-normal font-mono text-balance max-[1024px]:text-[48px] max-[1024px]:tracking-[-1.8px] max-[760px]:mb-3.5 max-[760px]:text-[clamp(34px,10.5vw,56px)] max-[760px]:tracking-[-0.03em]">
            Slow request?
            <br />
            Open the trace.
          </h1>
          <p className="mx-auto mb-[18px] max-w-[640px] text-[17px] leading-[1.8] text-pretty text-[var(--landing-muted)] max-[1024px]:text-base max-[1024px]:leading-[1.7] max-[760px]:max-w-[36ch] max-[760px]:text-[15px] max-[360px]:leading-[1.65]">
            StackNext captures OpenTelemetry spans, database queries, and errors
            from your Next.js dev server and keeps them on this machine. Query
            values are redacted before anything is stored.
          </p>
          <div className="mx-auto mt-2.5 grid w-[min(576px,100%)] justify-items-center gap-3.5">
            <SetupPrompt />
            <InstallCommand />
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------- inside / features */

const EXAMPLES = [
  {
    icon: ActivityIcon,
    title: 'The slow span, in context',
    copy: 'Pick a span in the timeline. Its request, duration, and child spans are right there.',
    detail: 'GET /projects/1 · drizzle select',
    visual: (
      <div className="flex h-4 gap-1" aria-hidden="true">
        <i className="w-1/4 rounded bg-[var(--landing-muted)]" />
        <i className="w-1/2 rounded bg-[var(--landing-line-2)]" />
        <i className="flex-1 rounded bg-[var(--landing-muted)]" />
      </div>
    ),
  },
  {
    icon: LayersIcon,
    title: 'Repeated queries, grouped',
    copy: 'StackNext groups queries by shape and strips the bound values, so repeated queries show up once, with a count and no parameter values attached.',
    detail: 'Query shape · values redacted',
    visual: (
      <div className="space-y-1 font-mono text-xs" aria-hidden="true">
        <div className="w-3/4 rounded bg-[var(--landing-secondary)] px-2">select from projects</div>
        <div className="rounded bg-[var(--landing-line-soft)] px-2">6 spans · one request</div>
      </div>
    ),
  },
  {
    icon: SlidersIcon,
    title: 'Compare runs',
    copy: 'Save a baseline from a captured run, then compare the next run against it.',
    detail: 'Example comparison · report only',
    visual: (
      <div className="space-y-1 font-mono text-xs" aria-hidden="true">
        {[1, 2].map((count) => (
          <div className="flex items-center gap-2" key={count}>
            <span>{count === 1 ? 'before' : 'after'}</span>
            <i className={count === 1 ? 'h-2 w-1/2 rounded bg-[var(--landing-muted)]' : 'h-2 w-1/4 rounded bg-[var(--landing-faint)]'} />
            <span>{count === 1 ? '512 ms' : '148 ms'}</span>
          </div>
        ))}
      </div>
    ),
  },
] as const

export function Dashboard(): React.ReactElement {
  return (
    <section className={landingSectionClass} id="inside" aria-labelledby="dashboard-title">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-4">
        <h2
          id="dashboard-title"
          className="m-0 text-[34px] leading-[1.2] font-medium tracking-[-1.3px] max-[760px]:text-[27px] max-[760px]:leading-[1.18] max-[760px]:tracking-[-0.8px]"
        >
          What the dashboard shows
        </h2>
        <ExternalLink
          className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline max-[760px]:min-h-11"
          href={LINKS.docs}
        >
          Dashboard guide <ArrowUpRight width={15} height={15} />
        </ExternalLink>
      </header>

      <div className="rounded-2xl border border-[var(--landing-line-2)] bg-[var(--landing-secondary)] p-[clamp(5px,1vw,14px)] max-[600px]:-mx-2 max-[600px]:rounded-xl max-[600px]:p-[3px]">
        <DashboardPreview />
      </div>

      <div id="features" className="mt-12 sm:mt-16">
        <h2 className="m-0 mb-5 max-w-3xl text-[34px] leading-[1.2] font-medium tracking-[-1.3px] text-balance max-[760px]:mb-4 max-[760px]:text-[27px] max-[760px]:leading-[1.18] max-[760px]:tracking-[-0.8px]">
          Slow spans and repeated queries, compared across runs.
        </h2>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {EXAMPLES.map(({ icon: Icon, title, copy, detail, visual }) => (
            <article
              key={title}
              className="flex min-w-0 flex-col rounded-2xl border border-[var(--landing-line)] bg-[var(--landing-secondary)] p-5"
            >
              <Icon width={22} height={22} className="text-[var(--landing-faint)]" aria-hidden="true" />
              <h3 className="mt-4 text-xl font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 mb-5 text-sm leading-relaxed text-[var(--landing-muted)]">{copy}</p>
              <figure className="mt-auto rounded-xl bg-[var(--landing-paper)] p-3 ring-1 ring-black/5">
                <figcaption className="mb-3 text-xs font-medium text-[var(--landing-muted)]">{detail}</figcaption>
                {visual}
              </figure>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ----------------------------------------------------------------------- faq */

export function Faq(): React.ReactElement {
  return (
    <section
      className={`${landingSectionClass} [padding-block:clamp(22px,3vw,38px)]`}
      aria-labelledby="faq-title"
    >
      <div className="mx-auto grid max-w-[760px] grid-cols-1 gap-[clamp(16px,2vw,24px)]">
        <h2
          id="faq-title"
          className="m-0 text-center text-[clamp(28px,3.6vw,44px)] leading-[1.2] font-medium max-[760px]:text-[27px]"
        >
          Questions before you install
        </h2>
        <FaqAccordion />
      </div>
    </section>
  )
}
