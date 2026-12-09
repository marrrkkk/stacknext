'use client'

import { useEffect } from 'react'

/**
 * Loads the taste-skill moment loader. The loader is a static ES module under
 * /public, so it is not part of the app bundle. Mounting is idempotent per
 * moment element, and the statement's markup is already in the shape the
 * moment expects, so the module may arrive before or after hydration safely.
 */
export function MomentLoader(): null {
  useEffect(() => {
    const script = document.createElement('script')
    script.type = 'module'
    script.src = '/assets/moments/moments.js'
    document.body.appendChild(script)

    return () => {
      script.remove()
    }
  }, [])

  return null
}
