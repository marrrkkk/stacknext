import { ACCESS_PATHS, COMPATIBILITY, FAQS, LINKS, SPECS } from '@/content/site'
import { CodeTabs } from '../code-tabs'
import { InstallCommand } from '../install-command'
import { AccessIcon, ArrowUpRight, LockIcon } from '../icons'
import { PrivacyBoundary } from '../illustrations'
import { SetupPrompt } from '../setup-prompt'
import { RuntimeDiagram } from '../system-diagram'
import { ButtonLink, SectionHead, TextLink } from '../primitives'
import { sectionClass } from '../styles'

const INLINE_CODE =
  'rounded-[5px] border border-line bg-code px-1.5 py-px font-mono text-[0.88em] text-[#c6c6c6]'

const CODE_BLOCK =
  'mt-4 block w-fit max-w-full overflow-x-auto rounded-[8px] border border-line bg-code px-3.5 py-2.5 font-mono text-[13px] text-[#c6c6c6]'

const PRODUCT_POINTS = [
  {
    title: 'Collect',
    body: 'Next.js emits spans for routes, renders and fetches. StackNext receives them on loopback and adds Drizzle and Prisma query events and server errors.',
  },
  {
    title: 'Correlate',
    body: 'Queries and errors attach to the request that produced them, so a slow route leads to the span or query inside it. Where a parent span is missing, the gap is reported rather than guessed.',
  },
  {
    title: 'Inspect',
    body: 'Open a request and move from route to span to query. MCP clients read the same sample, and the Agents page shows what an agent looked at.',
  },
] as const

const PRIVACY_POINTS = [
  'Collector binds to 127.0.0.1 or localhost. Other hosts are rejected.',
  'Ingest needs a bearer token. The token file is mode 0600.',
  'URLs keep the path. Sensitive keys become [redacted].',
  'No bodies, headers, cookies, query values, fragments or SQL bind parameters.',
  'The store has fixed capacity and retention, and drop counters show when it fills.',
  'Snapshots are frozen local files. Playwright screenshots and trace archives are never stored.',
  'No cloud client, account, analytics or AI provider.',
] as const

const NOT_LIST = [
  {
    title: 'Not a production APM.',
    body: 'There is no TLS, multi-user auth, clustering or production hardening. Keep the collector on loopback.',
  },
  {
    title: 'Not for Edge or the Pages Router.',
    body: 'It runs on the Node.js runtime with the Next.js App Router only.',
  },
  {
    title: 'Not a source editor.',
    body: 'It reads telemetry. It never runs SQL or EXPLAIN, edits code or recommends indexes.',
  },
  {
    title: 'Not a root-cause engine.',
    body: 'Six deterministic rules raise findings marked possible or observed, with the evidence attached.',
  },
] as const

export function Compatibility(): React.ReactElement {
  return (
    <section className="px-pad pb-[clamp(72px,9vw,120px)] max-720:pb-16" aria-label="Compatibility">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="text-[14px] text-ink-3">Works with your stack</p>
        <p className="text-[14px] text-ink-3">Drizzle, Prisma and Playwright adapters are optional.</p>
      </div>
      <ul
        className="grid grid-cols-6 gap-px overflow-hidden rounded-frame border border-line bg-line max-1040:grid-cols-3 max-720:grid-cols-2"
        data-reveal
      >
        {COMPATIBILITY.map((item) => (
          <li key={item.label} className="flex flex-col gap-1 bg-bg px-5 py-5">
            <span className="text-[15px] font-medium text-ink">{item.label}</span>
            <span className="text-[13px] text-ink-3">{item.note}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Product(): React.ReactElement {
  return (
    <section className={sectionClass} id="product" aria-labelledby="product-title">
      <SectionHead
        id="product-title"
        title={
          <>
            Follow one request
            <br />
            through the stack.
          </>
        }
        lede="Next.js already emits spans for routes, renders and fetches. StackNext adds query events and errors, then attaches them to the request that caused them. The sample is a fixed-size window kept in memory."
      />

      <div className="flow-root" data-reveal>
        <RuntimeDiagram />
      </div>

      <div
        className="mt-[clamp(48px,6vw,72px)] grid grid-cols-3 gap-px overflow-hidden rounded-frame border border-line bg-line max-860:grid-cols-1"
        data-reveal
      >
        {PRODUCT_POINTS.map((point) => (
          <article key={point.title} className="bg-bg p-7 max-940:p-6">
            <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-ink">{point.title}</h3>
            <p className="mt-3 max-w-[42ch] text-[15px] leading-[1.6] text-ink-2">{point.body}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

export function Access(): React.ReactElement {
  return (
    <section className={sectionClass} aria-labelledby="access-title">
      <SectionHead
        id="access-title"
        title={
          <>
            Read it where
            <br />
            you work.
          </>
        }
        lede="The dashboard, CLI and MCP server read the same local sample. Explore in the browser, script a check in the terminal, then let an agent investigate and verify its conclusion against the same evidence."
      />

      <div
        className="grid grid-cols-3 gap-px overflow-hidden rounded-frame border border-line bg-line max-940:grid-cols-1"
        data-reveal
      >
        {ACCESS_PATHS.map((item) => {
          const external = item.href.startsWith('http')
          return (
            <a
              key={item.number}
              className="group flex flex-col bg-bg p-7 transition-colors duration-[160ms] ease-soft hover:bg-card max-940:p-6"
              href={item.href}
              target={external ? '_blank' : undefined}
              rel={external ? 'noreferrer' : undefined}
            >
              <span className="grid size-10 place-items-center rounded-full border border-line-2 text-ink-2">
                <AccessIcon name={item.icon} width={18} height={18} />
              </span>
              <h3 className="mt-8 text-[20px] font-semibold tracking-[-0.02em] text-ink">
                {item.title}
              </h3>
              <p className="mt-3 flex-1 text-[15px] leading-[1.6] text-ink-2">{item.description}</p>
              <code className={CODE_BLOCK}>{item.command}</code>
              <span className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-medium text-ink">
                {item.linkLabel}
                <ArrowUpRight
                  className="transition-transform duration-[180ms] ease-soft group-hover:translate-x-[2px] group-hover:-translate-y-[2px]"
                  width={13}
                  height={13}
                  aria-hidden
                />
              </span>
            </a>
          )
        })}
      </div>
    </section>
  )
}

export function Setup(): React.ReactElement {
  return (
    <section className={sectionClass} id="install" aria-labelledby="setup-title">
      <SectionHead
        id="setup-title"
        title={
          <>
            Add it to your app.
            <br />
            Keep your instrumentation.
          </>
        }
        lede="Three commands from install to a live request sample. Or hand the setup to the coding agent you already use."
      />

      <div
        className="grid grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] items-start gap-[clamp(28px,4vw,64px)] max-940:grid-cols-1 max-940:gap-8"
        data-reveal
      >
        <div className="min-w-0">
          <SetupPrompt />

          <ol className="mt-10 border-t border-line">
            <li className="grid grid-cols-[32px_minmax(0,1fr)] gap-4 border-b border-line py-6">
              <span className="pt-0.5 font-mono text-[13px] text-ink-3">01</span>
              <div className="min-w-0">
                <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-ink">
                  Install the packages
                </h3>
                <p className="mt-2 text-[15px] leading-[1.6] text-ink-2">
                  Run this inside the Next.js app, not at the workspace root.
                </p>
                <code className={CODE_BLOCK}>
                  npm install @stacknext/next && npm install --save-dev @stacknext/cli
                </code>
              </div>
            </li>
            <li className="grid grid-cols-[32px_minmax(0,1fr)] gap-4 border-b border-line py-6">
              <span className="pt-0.5 font-mono text-[13px] text-ink-3">02</span>
              <div className="min-w-0">
                <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-ink">Run init</h3>
                <p className="mt-2 text-[15px] leading-[1.6] text-ink-2">
                  <code className={INLINE_CODE}>init</code> writes{' '}
                  <code className={INLINE_CODE}>stacknext.config.json</code> and creates{' '}
                  <code className={INLINE_CODE}>instrumentation.ts</code> if it doesn&apos;t exist.
                </p>
                <code className={CODE_BLOCK}>npx stacknext init</code>
              </div>
            </li>
            <li className="grid grid-cols-[32px_minmax(0,1fr)] gap-4 border-b border-line py-6">
              <span className="pt-0.5 font-mono text-[13px] text-ink-3">03</span>
              <div className="min-w-0">
                <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-ink">
                  Start the collector
                </h3>
                <p className="mt-2 text-[15px] leading-[1.6] text-ink-2">
                  <code className={INLINE_CODE}>dev</code> starts the collector, runs your
                  app&apos;s dev script, and writes a short-lived token to{' '}
                  <code className={INLINE_CODE}>.stacknext/run.json</code> with mode{' '}
                  <code className={INLINE_CODE}>0600</code>.
                </p>
                <code className={CODE_BLOCK}>npx stacknext dev</code>
              </div>
            </li>
          </ol>

          <div className="mt-6 flex items-start gap-3 rounded-[12px] border border-line bg-card p-4 text-[14px] leading-[1.6] text-ink-2">
            <LockIcon className="mt-0.5 flex-none text-ink-3" width={18} height={18} />
            <p>
              <strong className="font-medium text-ink">
                init never overwrites an existing instrumentation file.
              </strong>{' '}
              If another monitor already owns it, add StackNext inside it.
            </p>
          </div>

          <TextLink href={LINKS.quickstart} external className="mt-6">
            Read the quickstart
          </TextLink>
        </div>

        <CodeTabs />
      </div>
    </section>
  )
}

export function Privacy(): React.ReactElement {
  return (
    <section className={sectionClass} id="privacy" aria-labelledby="privacy-title">
      <SectionHead
        id="privacy-title"
        title={
          <>
            What gets captured,
            <br />
            and what doesn&apos;t.
          </>
        }
        lede="The collector listens on loopback and requires a token for writes. Bodies, headers, cookies, query values and SQL bind parameters are dropped before anything is stored."
      />

      <div
        className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] items-start gap-[clamp(28px,3vw,48px)] max-1180:grid-cols-1 max-1180:gap-8"
        data-reveal
      >
        <div className="max-w-[620px]">
          <p className="text-[15px] leading-[1.65] text-ink-2">
            Request data is redacted in your app process, then again in the collector. Only the
            redacted result reaches the in-memory store.
          </p>
          <ul className="mt-7 border-t border-line">
            {PRIVACY_POINTS.map((point) => (
              <li key={point} className="border-b border-line py-3.5 text-[15px] leading-[1.55] text-ink-2">
                {point}
              </li>
            ))}
          </ul>
          <TextLink href={LINKS.privacy} className="mt-6">
            Read the privacy model
          </TextLink>
        </div>

        <div className="grid min-w-0 max-720:min-h-0">
          <PrivacyBoundary />
        </div>
      </div>
    </section>
  )
}

export function Limits(): React.ReactElement {
  return (
    <section className={sectionClass} aria-labelledby="limits-title">
      <SectionHead
        id="limits-title"
        title="Built for local development."
        lede="The sample is bounded and the collector stays on your machine. The known gaps are documented, not hidden."
      />

      <div
        className="grid grid-cols-2 items-start gap-[clamp(28px,5vw,80px)] max-940:grid-cols-1 max-940:gap-12"
        data-reveal
      >
        <dl className="border-t border-line">
          {SPECS.map((spec) => (
            <div
              key={spec.label}
              className="grid grid-cols-[minmax(120px,0.4fr)_minmax(0,1fr)] gap-6 border-b border-line py-4 max-560:grid-cols-1 max-560:gap-1"
            >
              <dt className="text-[14px] text-ink-3">{spec.label}</dt>
              <dd className="font-mono text-[13.5px] text-ink">{spec.value}</dd>
            </div>
          ))}
        </dl>

        <div>
          <ul className="border-t border-line">
            {NOT_LIST.map((item) => (
              <li key={item.title} className="border-b border-line py-4">
                <p className="text-[16px] font-medium text-ink">{item.title}</p>
                <p className="mt-1.5 text-[15px] leading-[1.6] text-ink-2">{item.body}</p>
              </li>
            ))}
          </ul>
          <TextLink href={LINKS.limitations} className="mt-7">
            Read the limitations
          </TextLink>
        </div>
      </div>
    </section>
  )
}

export function Faq(): React.ReactElement {
  return (
    <section className={sectionClass} id="faq" aria-labelledby="faq-title">
      <SectionHead
        id="faq-title"
        title={
          <>
            Before you
            <br />
            install.
          </>
        }
        lede="Short answers about the supported stack, privacy and what StackNext leaves out."
      />

      <div
        className="grid grid-cols-[minmax(0,0.62fr)_minmax(0,1.38fr)] items-start gap-[clamp(28px,5vw,80px)] max-940:grid-cols-1 max-940:gap-8"
        data-reveal
      >
        <div>
          <p className="max-w-[30ch] text-[15px] leading-[1.6] text-ink-2">
            Still deciding? The limitations page lists the supported stack, retention windows and
            known gaps.
          </p>
          <TextLink href={LINKS.limitations} className="mt-6">
            Read limitations
          </TextLink>
        </div>

        <div className="border-t border-line">
          {FAQS.map((item) => (
            <details className="group border-b border-line" key={item.question} name="stacknext-faq">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[16px] font-medium tracking-[-0.01em] text-ink transition-colors duration-[160ms] ease-soft hover:text-ink-2 [&::-webkit-details-marker]:hidden">
                <span>{item.question}</span>
                <span className="relative size-3 flex-none" aria-hidden="true">
                  <i className="absolute top-1/2 left-0 h-px w-3 bg-ink-3" />
                  <i className="absolute top-1/2 left-0 h-px w-3 rotate-90 bg-ink-3 transition-transform duration-[260ms] ease-soft group-open:rotate-0" />
                </span>
              </summary>
              <p className="max-w-[68ch] animate-[faq-in_280ms_var(--ease-soft)_both] pb-6 text-[15px] leading-[1.65] text-ink-2">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export function Cta(): React.ReactElement {
  return (
    <section className={sectionClass} id="start" aria-labelledby="cta-title">
      <div className="max-w-[860px]" data-reveal>
        <h2
          className="text-balance text-[clamp(2.25rem,4.8vw,4rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-ink"
          id="cta-title"
        >
          Try it on the app you are debugging.
        </h2>
        <p className="mt-5 max-w-[52ch] text-[16px] leading-[1.6] text-ink-2">
          Install the packages, run init, then start the app with stacknext dev. No account and no
          API key. StackNext does not upload telemetry.
        </p>
        <div className="mt-8 max-w-xl">
          <InstallCommand />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href={LINKS.quickstart} external>
            Read the quickstart
          </ButtonLink>
          <ButtonLink href={LINKS.github} external variant="secondary" icon="github">
            View on GitHub
          </ButtonLink>
        </div>
      </div>
    </section>
  )
}
