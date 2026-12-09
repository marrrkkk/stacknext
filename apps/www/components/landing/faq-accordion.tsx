'use client'

import { useId, useState } from 'react'
import { FAQS } from '@/content/site'

function PlusIcon({ open }: { open: boolean }): React.ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      className={`shrink-0 text-[var(--landing-faint)] transition-transform duration-[160ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${open ? 'rotate-45' : ''}`}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function FaqAccordion(): React.ReactElement {
  const [open, setOpen] = useState<string | null>(null)
  const uid = useId()

  return (
    <div data-slot="faq" className="pt-[clamp(16px,2vw,24px)]">
      {FAQS.map((item) => {
        const questionId = `${uid}-${item.question}-question`
        const answerId = `${uid}-${item.question}-answer`
        const isOpen = open === item.question
        return (
          <div className="border-t border-[#23232314] last:border-b" key={item.question}>
            <h3 className="m-0 [font:inherit]">
              <button
                className="flex min-h-[72px] w-full cursor-pointer items-center justify-between gap-6 border-0 bg-transparent py-5 text-left text-[17px] leading-[1.5] font-medium hover:text-[var(--landing-accent)] focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--landing-accent)] max-[760px]:min-h-[68px] max-[760px]:gap-4 max-[760px]:py-[18px] max-[760px]:text-base max-[600px]:min-h-16 max-[600px]:py-4 max-[600px]:text-[15px]"
                type="button"
                id={questionId}
                data-slot="faq-question"
                aria-expanded={isOpen}
                aria-controls={isOpen ? answerId : undefined}
                onClick={() => setOpen(isOpen ? null : item.question)}
              >
                {item.question}
                <PlusIcon open={isOpen} />
              </button>
            </h3>
            <div
              className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${isOpen ? '[grid-template-rows:1fr]' : '[grid-template-rows:0fr]'}`}
              id={answerId}
              role="region"
              aria-labelledby={questionId}
              aria-hidden={!isOpen}
            >
              <div
                className={`min-h-0 overflow-hidden transition-opacity duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${isOpen ? 'opacity-100' : 'opacity-0'}`}
              >
                <p className="m-0 max-w-[640px] pt-0 pr-9 pb-6 pl-0 text-[15px] leading-[1.75] max-[760px]:pr-5 max-[600px]:text-sm">
                  {item.answer}
                </p>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
