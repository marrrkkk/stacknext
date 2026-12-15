import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import Script from 'next/script'

const Inter = localFont({
  src: './assets/inter-latin-standard-normal.woff2',
  variable: '--font-inter',
  weight: '100 900',
  display: 'swap',
})

const JetBrainsMono = localFont({
  src: './assets/jetbrains-mono-latin-wght-normal.woff2',
  variable: '--font-jetbrains',
  weight: '100 800',
  display: 'swap',
})
import { HOME_TITLE, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/content/metadata'
import { siteJsonLd } from '@/content/structured-data'
import { JsonLd } from '@/components/json-ld'
import './globals.css'
import './landing.css'

export const metadata: Metadata = {
  // Set NEXT_PUBLIC_SITE_URL to the deployed origin to resolve absolute
  // canonical and social image URLs. Without it, pages omit those tags rather
  // than pointing at an invented domain.
  ...(SITE_URL ? { metadataBase: new URL(SITE_URL) } : {}),
  title: {
    default: HOME_TITLE,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  category: 'Developer tools',
  authors: [{ name: 'StackNext contributors' }],
  creator: 'StackNext contributors',
  publisher: 'StackNext contributors',
  manifest: '/brand/site.webmanifest',
  icons: {
    icon: [
      { url: '/brand/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/brand/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/brand/favicon-48.png', sizes: '48x48', type: 'image/png' },
    ],
    apple: [{ url: '/brand/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fafafa' },
    { media: '(prefers-color-scheme: dark)', color: '#0f0f0f' },
  ],
  colorScheme: 'light dark',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <html
      lang="en"
      className={`m-enter ${Inter.variable} ${JetBrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <Script id="theme-init" strategy="beforeInteractive">
          {`try{var t=localStorage.getItem('stacknext-site-theme');document.documentElement.dataset.theme=(t==='light'||t==='dark')?t:'dark'}catch(e){document.documentElement.dataset.theme='dark'}`}
        </Script>
      </head>
      <body>
        <JsonLd data={siteJsonLd()} />
        {children}
      </body>
    </html>
  )
}
