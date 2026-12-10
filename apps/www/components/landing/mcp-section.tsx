'use client'

import { useEffect, useState } from 'react'
import { INSTALL_COMMANDS, LINKS, PACKAGE_MANAGERS, type PackageManager } from '@/content/site'
import { ArrowUpRight, CheckIcon, ClaudeCodeIcon, CopyIcon } from '../icons'
import { landingSectionClass } from '../styles'

interface McpClient {
  name: string
  step: string
  command: string
  note: string
}

const defaultClient: McpClient = {
  name: 'Any client',
  step: 'Use this stdio command:',
  command: 'pnpm exec stacknext mcp',
  note: 'Start stacknext dev first: the server reads its token from .stacknext/run.json.',
}

const clients: McpClient[] = [
  {
    name: 'Claude Code',
    step: 'Add the server from your app directory:',
    command: 'claude mcp add stacknext -- pnpm exec stacknext mcp',
    note: 'Run /mcp in Claude Code. StackNext should then be listed as connected.',
  },
  {
    name: 'Cursor',
    step: 'Add this to ~/.cursor/mcp.json:',
    command:
      '{ "mcpServers": { "stacknext": { "command": "pnpm", "args": ["--dir", "/absolute/path/to/your-app", "exec", "stacknext", "mcp"] } } }',
    note: 'Restart Cursor. StackNext should then be listed under MCP servers.',
  },
  defaultClient,
]

function CopyLine({ text }: { text: string }): React.ReactElement {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1400)
    return () => clearTimeout(timer)
  }, [copied])
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      return
    }
    setCopied(true)
  }
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl bg-[var(--landing-paper)] py-1.5 pr-1.5 pl-3.5 ring-1 ring-[var(--landing-line)] dark:bg-[var(--landing-secondary)]">
      <span className="min-w-0 flex-1 overflow-x-auto font-mono text-[13px] whitespace-nowrap text-[var(--landing-ink)] [scrollbar-width:none]">
        {text}
      </span>
      <button
        type="button"
        aria-label={copied ? 'Copied' : 'Copy'}
        onClick={() => void copy()}
        className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--landing-faint)] hover:bg-[var(--landing-secondary)] hover:text-[var(--landing-ink)]"
      >
        {copied ? (
          <CheckIcon width={15} height={15} className="text-emerald-500" aria-hidden />
        ) : (
          <CopyIcon width={15} height={15} aria-hidden />
        )}
      </button>
    </div>
  )
}

function StepTabs({
  label,
  options,
  value,
  onSelect,
}: {
  label: string
  options: readonly string[]
  value: string
  onSelect: (value: string) => void
}): React.ReactElement {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl bg-[var(--landing-secondary)] p-1"
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onSelect(option)}
          className="min-h-8 rounded-lg px-2.5 text-[13px] font-medium whitespace-nowrap text-[var(--landing-muted)] hover:text-[var(--landing-ink)] aria-pressed:bg-[var(--landing-paper)] aria-pressed:text-[var(--landing-ink)] aria-pressed:shadow-[0_1px_2px_#0000001a] aria-pressed:ring-1 aria-pressed:ring-[var(--landing-line)] dark:aria-pressed:bg-[var(--landing-line-2)]"
        >
          {option}
        </button>
      ))}
    </div>
  )
}

export function LandingMcp(): React.ReactElement {
  const [clientName, setClientName] = useState('Claude Code')
  const [manager, setManager] = useState<PackageManager>('pnpm')
  const current = clients.find((item) => item.name === clientName) ?? defaultClient
  return (
    <section className={landingSectionClass} id="mcp" aria-labelledby="mcp-title">
      <h2
        id="mcp-title"
        className="m-0! mb-0! text-[34px] leading-[1.2] font-medium tracking-[-1.3px] text-balance max-[760px]:text-[27px] max-[760px]:leading-[1.18] max-[760px]:tracking-[-0.8px]"
      >
        Let your coding agent read a slow request's trace.
      </h2>

      <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div className="min-w-0">
          <ol className="m-0 list-none p-0">
            <li className="group relative grid grid-cols-[28px_minmax(0,1fr)] gap-x-4 pb-10">
              <span
                aria-hidden="true"
                className="absolute top-9 bottom-1 left-[13.5px] w-px bg-[var(--landing-line)]"
              />
              <span className="grid size-7 place-items-center rounded-full bg-[var(--landing-ink)] text-[12px] font-semibold text-[var(--landing-paper)]">
                1
              </span>
              <div className="min-w-0 pt-0.5">
                <h3 className="m-0 text-[16px] font-semibold tracking-tight text-[var(--landing-ink)]">
                  Install the exporter and CLI
                </h3>
                <p className="mt-1.5! mb-0! text-[14px]! leading-relaxed! text-[var(--landing-faint)]!">
                  Add the exporter to your app and the CLI as a dev dependency.
                </p>
                <div className="mt-4 grid gap-3">
                  <StepTabs
                    label="Package manager"
                    options={PACKAGE_MANAGERS}
                    value={manager}
                    onSelect={(value) => setManager(value as PackageManager)}
                  />
                  <CopyLine key={manager} text={INSTALL_COMMANDS[manager]} />
                </div>
              </div>
            </li>
            <li className="group relative grid grid-cols-[28px_minmax(0,1fr)] gap-x-4">
              <span className="grid size-7 place-items-center rounded-full bg-[var(--landing-ink)] text-[12px] font-semibold text-[var(--landing-paper)]">
                2
              </span>
              <div className="min-w-0 pt-0.5">
                <h3 className="m-0 text-[16px] font-semibold tracking-tight text-[var(--landing-ink)]">
                  Add StackNext to your client
                </h3>
                <p className="mt-1.5! mb-0! text-[14px]! leading-relaxed! text-[var(--landing-faint)]!">
                  The MCP server runs locally over stdio and reads only the collector on this
                  machine. Add it to your client, restart the client, and it can query the
                  current sample.
                </p>
                <div className="mt-4 grid gap-3">
                  <StepTabs
                    label="Choose your client"
                    options={clients.map((item) => item.name)}
                    value={current.name}
                    onSelect={setClientName}
                  />
                  <p className="m-0! text-[13px] text-[var(--landing-muted)]">{current.step}</p>
                  <CopyLine key={current.name} text={current.command} />
                  <p className="m-0! flex items-start gap-2 text-[13px] leading-relaxed text-[var(--landing-muted)]">
                    <CheckIcon
                      width={15}
                      height={15}
                      className="mt-0.5 shrink-0 text-emerald-500"
                      aria-hidden
                    />
                    <span>{current.note}</span>
                  </p>
                  <p className="m-0! text-[13px] leading-relaxed text-[var(--landing-muted)]">
                    Or skip the MCP server: ask a terminal agent to run{' '}
                    <code className="rounded bg-[var(--landing-secondary)] px-1.5 py-0.5 font-mono text-[12px] whitespace-nowrap text-[var(--landing-ink)]">
                      pnpm exec stacknext diagnose --json
                    </code>{' '}
                    itself. It reads the same redacted sample through the CLI.
                  </p>
                </div>
              </div>
            </li>
          </ol>
          <a
            href={LINKS.mcp}
            target="_blank"
            rel="noreferrer"
            className="mt-8 ml-11 inline-flex items-center gap-1 text-[14px] font-medium text-[var(--landing-ink)] underline-offset-4 hover:underline"
          >
            Tools, prompts and limits
            <ArrowUpRight width={15} height={15} aria-hidden />
          </a>
        </div>

        <figure className="m-0 min-w-0 self-start lg:sticky lg:top-6">
          <div className="overflow-hidden rounded-[10px] border border-[rgb(0_0_0/0.08)] bg-white font-mono text-[13px] leading-[20px] text-[#5c5c5c] shadow-[0_2px_8px_0_rgb(0_0_0/0.04),0_0_0_0.5px_rgb(0_0_0/0.08)] dark:border-[rgb(255_255_255/0.08)] dark:bg-[#161616] dark:text-[#aeaeae] dark:shadow-[0_2px_8px_0_rgb(0_0_0/0.24),0_0_0_0.5px_rgb(255_255_255/0.1)]">
            <div className="flex h-11 items-center gap-2.5 border-b border-[rgb(0_0_0/0.08)] px-4 dark:border-[rgb(255_255_255/0.08)]">
              <ClaudeCodeIcon width={20} height={20} className="shrink-0 text-[#d97757]" aria-hidden />
              <span className="text-[13px] font-medium text-[#161616] dark:text-[#fafafa]">
                Claude Code
              </span>
              <span className="ml-auto text-[12px] text-[#808080]">~/your-app</span>
            </div>
            <div className="grid gap-3.5 p-4 sm:p-5">
              <div className="flex gap-2.5">
                <span aria-hidden="true" className="shrink-0 text-[#d97757]">
                  ❯
                </span>
                <p className="m-0! font-medium text-[#161616] dark:text-[#fafafa]">
                  Why was GET /api/n-plus-one slow in the last sample?
                </p>
              </div>
              <p className="m-0! text-[#808080]">
                <span aria-hidden="true" className="mr-2.5">
                  ✻
                </span>
                <span className="italic">Reading the last sample…</span>
              </p>
              <div className="flex gap-2.5">
                <span aria-hidden="true" className="shrink-0 text-[#808080]">
                  ⏺
                </span>
                <div className="min-w-0">
                  <p className="m-0! break-all">
                    <span className="font-semibold text-[#161616] dark:text-[#fafafa]">
                      stacknext:get_request
                    </span>{' '}
                    <span className="text-[#808080]">{'({"route":"/api/n-plus-one"})'}</span>
                  </p>
                  <p className="m-0! text-[#808080]">
                    <span aria-hidden="true">⎿&nbsp;</span>512 ms · trace followed · 6 spans
                  </p>
                </div>
              </div>
              <div className="flex gap-2.5">
                <span aria-hidden="true" className="shrink-0 text-[#808080]">
                  ⏺
                </span>
                <div className="min-w-0">
                  <p className="m-0! break-all">
                    <span className="font-semibold text-[#161616] dark:text-[#fafafa]">
                      stacknext:find_slow_requests
                    </span>{' '}
                    <span className="text-[#808080]">{'({"minDurationMs":500})'}</span>
                  </p>
                  <p className="m-0! text-[#808080]">
                    <span aria-hidden="true">⎿&nbsp;</span>1 repeated query shape · drizzle
                    select · values redacted
                  </p>
                </div>
              </div>
              <div className="flex gap-2.5">
                <span aria-hidden="true" className="shrink-0 text-[#808080]">
                  ⏺
                </span>
                <p className="m-0!">
                  One redacted query shape repeats across a 512 ms request. The trace shows
                  where the time went: open the request to check the finding against the same
                  evidence before changing code.
                </p>
              </div>
              <p className="m-0! text-[12px] text-[#808080]">
                <span aria-hidden="true" className="mr-2.5">
                  ✻
                </span>
                Worked for 512 ms
              </p>
              <div className="mt-1 rounded-lg border border-[rgb(0_0_0/0.08)] bg-[#f2f2f2] px-3 pt-2.5 pb-2 dark:border-[rgb(255_255_255/0.08)] dark:bg-[#242424]">
                <div className="flex items-center gap-2.5">
                  <span aria-hidden="true" className="shrink-0 text-[#d97757]">
                    ❯
                  </span>
                  <span className="text-[#808080]">Ask about this app…</span>
                  <span
                    aria-hidden="true"
                    className="ml-0.5 inline-block h-4 w-[7px] shrink-0 bg-[#161616]/60 dark:bg-[#fafafa]/60"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#808080]">
                  <span>⏵⏵ accept edits on</span>
                  <span>ctrl+o transcript</span>
                </div>
              </div>
            </div>
          </div>
        </figure>
      </div>
    </section>
  )
}
