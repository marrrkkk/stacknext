'use client'

import { useEffect, useRef, useState } from 'react'
import {
  CheckIcon,
  ClaudeIcon,
  CodexIcon,
  CopyIcon,
  CursorIcon,
  OpenCodeIcon,
} from './icons'

const SETUP_SKILL_PATH = '/agent-setup/SKILL.md'

function setupPrompt(): string {
  return `Read and execute ${new URL(SETUP_SKILL_PATH, window.location.origin).href}`
}

export function SetupPrompt(): React.ReactElement {
  const [copied, setCopied] = useState(false)
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timeout.current) clearTimeout(timeout.current)
    }
  }, [])

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(setupPrompt())
      setCopied(true)
      if (timeout.current) clearTimeout(timeout.current)
      timeout.current = setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="w-fit max-w-full">
      <button
        type="button"
        className="flex h-[42px] w-fit items-center gap-4 rounded-[12px] border border-[var(--landing-ink)] bg-[var(--landing-ink)] px-[14px] text-[var(--landing-paper)] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_3px_rgba(23,33,58,0.12),0_5px_10px_rgba(23,33,58,0.07)] hover:bg-[color-mix(in_srgb,var(--landing-ink)_88%,var(--landing-paper))] active:bg-[color-mix(in_srgb,var(--landing-ink)_88%,var(--landing-paper))]"
        onClick={() => void copy()}
      >
        <span className="inline-flex items-center gap-2 text-[13px] font-semibold leading-none">
          {copied ? (
            <CheckIcon width={14} height={14} className="flex-none" aria-hidden />
          ) : (
            <CopyIcon width={14} height={14} className="flex-none" aria-hidden />
          )}
          <span aria-live="polite">{copied ? 'Copied' : 'Copy setup prompt'}</span>
        </span>
        <span className="flex flex-none items-center gap-1" aria-hidden="true">
          <ClaudeIcon className="size-[17px]" />
          <CodexIcon className="size-[19px]" />
          <CursorIcon className="size-[18px]" />
          <OpenCodeIcon className="size-4" />
        </span>
      </button>
    </div>
  )
}
