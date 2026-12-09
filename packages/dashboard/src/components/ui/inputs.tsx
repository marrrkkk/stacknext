import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
} from 'react'
import { Icon } from '../Icon'
import { createPortal } from 'react-dom'

import {
  cx,
} from './shared'

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  label = 'Search',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label?: string
}): ReactElement {
  return (
    <label className="search">
      <Icon name="search" size={14} />
      <input
        type="search"
        value={value}
        aria-label={label}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          className="search__clear"
          onClick={() => onChange('')}
          aria-label="Clear search"
        >
          <Icon name="close" size={12} />
        </button>
      )}
    </label>
  )
}
interface SelectMenuStyle {
  top: string
  left: string
  minWidth: string
}

export function Select({
  value,
  onChange,
  options,
  label,
}: {
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
  label: string
}): ReactElement {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [menuStyle, setMenuStyle] = useState<SelectMenuStyle | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLUListElement | null>(null)
  const typeaheadRef = useRef({ query: '', timestamp: 0 })
  const listboxId = useId()
  const selectedIndex = options.findIndex((option) => option.value === value)
  const selectedLabel = options.find((option) => option.value === value)?.label ?? value

  const openMenu = useCallback((): void => {
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    setMenuStyle({
      top: `${rect.bottom + 4}px`,
      left: `${rect.left}px`,
      minWidth: `${rect.width}px`,
    })
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setOpen(true)
  }, [selectedIndex])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent): void => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    const position = (): void => {
      const trigger = triggerRef.current
      const menu = menuRef.current
      if (!trigger || !menu) return
      const triggerRect = trigger.getBoundingClientRect()
      const menuRect = menu.getBoundingClientRect()
      const margin = 8
      const gap = 4
      let top = triggerRect.bottom + gap
      if (top + menuRect.height > window.innerHeight - margin) {
        top = triggerRect.top - menuRect.height - gap
      }
      top = Math.max(margin, Math.min(top, window.innerHeight - menuRect.height - margin))
      let left = triggerRect.left
      if (left + menuRect.width > window.innerWidth - margin) {
        left = triggerRect.right - menuRect.width
      }
      left = Math.max(margin, Math.min(left, window.innerWidth - menuRect.width - margin))
      setMenuStyle({
        top: `${top}px`,
        left: `${left}px`,
        minWidth: `${triggerRect.width}px`,
      })
    }
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    document.getElementById(`${listboxId}-option-${activeIndex}`)?.scrollIntoView({
      block: 'nearest',
    })
  }, [activeIndex, listboxId, open])

  const choose = useCallback(
    (index: number): void => {
      const option = options[index]
      if (!option) return
      onChange(option.value)
      setOpen(false)
      triggerRef.current?.focus()
    },
    [onChange, options],
  )

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    if (
      event.key.length === 1 &&
      event.key !== ' ' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      const now = Date.now()
      const typeahead = typeaheadRef.current
      if (now - typeahead.timestamp > 500) typeahead.query = ''
      typeahead.query += event.key.toLowerCase()
      typeahead.timestamp = now
      let match = options.findIndex((option) =>
        option.label.toLowerCase().startsWith(typeahead.query),
      )
      if (match < 0) {
        typeahead.query = event.key.toLowerCase()
        match = options.findIndex((option) =>
          option.label.toLowerCase().startsWith(typeahead.query),
        )
      }
      if (match >= 0) {
        event.preventDefault()
        if (!open) openMenu()
        setActiveIndex(match)
      }
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (open) {
        setActiveIndex((index) => Math.min(index + 1, Math.max(options.length - 1, 0)))
      } else {
        openMenu()
      }
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (open) {
        setActiveIndex((index) => Math.max(index - 1, 0))
      } else {
        openMenu()
      }
      return
    }
    if (event.key === 'Home' && open) {
      event.preventDefault()
      setActiveIndex(0)
      return
    }
    if (event.key === 'End' && open) {
      event.preventDefault()
      setActiveIndex(Math.max(options.length - 1, 0))
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (open) {
        choose(activeIndex)
      } else {
        openMenu()
      }
      return
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
      return
    }
    if (event.key === 'Tab') setOpen(false)
  }

  return (
    <div className={cx('select', open && 'select--open')}>
      <button
        type="button"
        ref={triggerRef}
        className="select__trigger"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open ? `${listboxId}-option-${activeIndex}` : undefined}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={onKeyDown}
      >
        <span className="select__value">{selectedLabel}</span>
        <Icon name="chevron-down" size={14} className="select__chevron" />
      </button>
      {open &&
        menuStyle &&
        createPortal(
          <ul
            ref={menuRef}
            id={listboxId}
            className="select__menu"
            role="listbox"
            aria-label={label}
            style={menuStyle}
          >
            {options.map((option, index) => {
              const selected = option.value === value
              return (
                <li
                  key={option.value}
                  id={`${listboxId}-option-${index}`}
                  role="option"
                  aria-selected={selected}
                  className={cx(
                    'select__option',
                    index === activeIndex && 'select__option--active',
                    selected && 'select__option--selected',
                  )}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(index)}
                >
                  <span className="select__option-check" aria-hidden="true">
                    <Icon name="check" size={14} />
                  </span>
                  <span className="select__option-label">{option.label}</span>
                </li>
              )
            })}
          </ul>,
          document.body,
        )}
    </div>
  )
}
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}): ReactElement {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="toggle__track" aria-hidden="true">
        <span className="toggle__thumb" />
      </span>
      {label}
    </label>
  )
}
