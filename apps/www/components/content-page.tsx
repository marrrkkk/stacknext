import type { ReactNode } from 'react'
import { breadcrumbJsonLd } from '@/content/structured-data'
import { LINKS } from '@/content/site'
import { JsonLd } from './json-ld'
import { SiteFooter } from './site-footer'
import { SiteHeader } from './site-header'
import { contentProseClass, landingFrameClass, landingPageClass } from './styles'

const LEGAL_LINKS = [
  { label: 'Privacy', path: LINKS.privacy },
  { label: 'License', path: LINKS.license },
  { label: 'Limitations', path: LINKS.limitations },
  { label: 'Changelog', path: LINKS.changelog },
] as const

export function ContentPage({
  title,
  lede,
  updated,
  breadcrumb,
  path,
  children,
}: {
  title: string
  lede: string
  updated: string
  breadcrumb: string
  path: string
  children: ReactNode
}): React.ReactElement {
  return (
    <div className={landingPageClass}>
      <div className={landingFrameClass}>
        <SiteHeader />
        <main id="main" className="mx-auto w-full max-w-[760px] px-5 py-10 sm:px-8 sm:py-16">
          <nav
            aria-label="Legal pages"
            className="mb-8 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[var(--landing-faint)]"
          >
            {LEGAL_LINKS.map((link) => {
              const current = link.path === path
              return (
                <a
                  key={link.path}
                  href={link.path}
                  aria-current={current ? 'page' : undefined}
                  className={
                    current
                      ? 'font-medium text-[var(--landing-ink)]'
                      : 'transition-colors duration-[160ms] ease-soft hover:text-[var(--landing-ink)]'
                  }
                >
                  {link.label}
                </a>
              )
            })}
          </nav>
          <JsonLd
            data={breadcrumbJsonLd([
              { name: 'Home', path: '/' },
              { name: breadcrumb, path },
            ])}
          />
          <h1 className="mb-6 text-[clamp(28px,4vw,38px)] leading-[1.15] font-medium tracking-tight text-[var(--landing-ink)]">
            {title}
          </h1>
          <article
            className={`text-[15px] leading-[1.8] text-[var(--landing-muted)] ${contentProseClass}`}
          >
            <p className="mt-3">
              Updated {updated}. {lede}
            </p>
            {children}
          </article>
        </main>
        <SiteFooter />
      </div>
    </div>
  )
}
