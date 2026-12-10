import type { Metadata } from 'next'
import { HOME_TITLE, SITE_DESCRIPTION, pageMetadata } from '@/content/metadata'
import { faqJsonLd } from '@/content/structured-data'
import { JsonLd } from '@/components/json-ld'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { LandingMcp } from '@/components/landing/mcp-section'
import { Dashboard, Faq, Hero } from '@/components/landing/sections'
import { landingFrameClass, landingPageClass } from '@/components/styles'
import './preview.css'

export const metadata: Metadata = pageMetadata({
  title: { absolute: HOME_TITLE },
  socialTitle: HOME_TITLE,
  description: SITE_DESCRIPTION,
  path: '/',
})

export default function Page(): React.ReactElement {
  return (
    <div className={landingPageClass}>
      <div className={landingFrameClass}>
        <SiteHeader />
        <main id="main">
          <Hero />
          <Dashboard />
          <LandingMcp />
          <Faq />
        </main>
        <SiteFooter />
      </div>
      <JsonLd data={faqJsonLd()} />
    </div>
  )
}
