import { LINKS } from '@/content/site'
import { InstallCommand } from '../install-command'
import { ButtonLink, ProductFrame, Screenshot } from '../primitives'

export function Hero(): React.ReactElement {
  return (
    <section
      className="px-pad pt-[clamp(132px,16vh,168px)] pb-[clamp(56px,7vw,96px)] max-720:pt-[112px]"
      id="top"
      aria-labelledby="hero-title"
    >
      <div className="max-w-[820px]">
        <p className="text-[14px] text-ink-3">MIT licensed · Next.js 15 and 16 · App Router</p>
        <h1
          className="mt-5 text-balance text-[clamp(2.6rem,6vw,5rem)] font-semibold leading-[1.02] tracking-[-0.045em] text-ink max-720:text-[clamp(2.3rem,10.5vw,3.25rem)]"
          id="hero-title"
        >
          Debug slow Next.js requests on your machine.
        </h1>
        <p className="mt-6 max-w-[38rem] text-pretty text-[clamp(1.0625rem,1.3vw,1.1875rem)] leading-[1.6] text-ink-2">
          StackNext collects the spans Next.js already emits, adds Drizzle and Prisma queries and
          server errors, and ties each one to the request that produced it. Read the result in a
          dashboard, in a terminal, or through an MCP server your coding agent can call.
        </p>
        <div className="mt-9 max-w-xl">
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

      <div className="mt-[clamp(56px,7vw,88px)]">
        <ProductFrame label="StackNext / Overview" meta={null}>
          <Screenshot
            base="overview"
            alt="StackNext overview dashboard showing requests, latency, database activity, errors and diagnostics from the example app"
            priority
          />
        </ProductFrame>
      </div>
    </section>
  )
}
