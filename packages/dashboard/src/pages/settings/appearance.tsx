import type { ReactElement } from 'react'
import type { Theme } from '../../hooks'
import { Icon } from '../../components/Icon'
import { SettingsSection } from '../../components/settings'
import { shortcutLabel } from '../../components/ui'
import { NEXT_THEME, THEME_LABEL, THEME_OPTIONS } from './settings-data'

export function AppearanceSection({
  theme,
  onThemeChange,
}: {
  theme: Theme
  onThemeChange: (theme: Theme) => void
}): ReactElement {
  return (
<SettingsSection
            id="appearance"
            title="Appearance"
            description="Theme preference is stored in this browser"
            source="Stored in this browser"
          >
            <div className="settings-panel">
              <fieldset className="theme-fieldset">
                <legend className="sr-only">Theme</legend>
                <div className="theme-options">
                  {THEME_OPTIONS.map((option) => {
                    const selected = theme === option.value
                    return (
                      <label
                        key={option.value}
                        className={
                          selected
                            ? 'theme-option theme-option--active'
                            : 'theme-option'
                        }
                      >
                        <input
                          type="radio"
                          name="theme"
                          value={option.value}
                          checked={selected}
                          onChange={() => onThemeChange(option.value)}
                        />
                        <Icon name={option.icon} size={18} />
                        <span className="theme-option__label">{option.label}</span>
                        {selected && (
                          <Icon
                            name="check"
                            size={14}
                            className="theme-option__check"
                          />
                        )}
                      </label>
                    )
                  })}
                </div>
              </fieldset>
              <p className="settings-note">
                The dashboard follows the system theme by default and works fully
                offline.
              </p>
            </div>
          </SettingsSection>
  )
}

export function NavigationSection({
  theme,
  onCycleTheme,
}: {
  theme: Theme
  onCycleTheme: () => void
}): ReactElement {
  return (
<SettingsSection
            id="navigation"
            title="Navigation"
            description="Make the dashboard fit the way you move through it"
          >
            <div className="settings-group">
              <div className="settings-row">
                <div className="settings-row__body">
                  <div className="settings-row__label">Command menu</div>
                  <div className="settings-row__description">
                    Search and jump to any view, filtered list or action.
                  </div>
                </div>
                <div className="settings-row__value">
                  <kbd className="kbd">{shortcutLabel('K')}</kbd>
                </div>
              </div>
              <div className="settings-row">
                <div className="settings-row__body">
                  <div className="settings-row__label">Cycle theme</div>
                  <div className="settings-row__description">
                    Move between dark, light and system without opening this page.
                  </div>
                </div>
                <div className="settings-row__value">
                  <button
                    type="button"
                    className="button button--secondary button--small"
                    onClick={onCycleTheme}
                    aria-label={`Switch to ${THEME_LABEL[NEXT_THEME[theme]]} theme`}
                  >
                    <Icon
                      name={
                        NEXT_THEME[theme] === 'dark'
                          ? 'moon'
                          : NEXT_THEME[theme] === 'light'
                            ? 'sun'
                            : 'monitor'
                      }
                      size={14}
                    />
                    Next: {THEME_LABEL[NEXT_THEME[theme]]}
                  </button>
                </div>
              </div>
            </div>
          </SettingsSection>
  )
}
