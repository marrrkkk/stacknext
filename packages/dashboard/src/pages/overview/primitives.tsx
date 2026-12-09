import { Icon } from '../../components/Icon'

export function redactedMessage(message: string): React.ReactNode {
  return message.split(/(\[redacted\])/g).map((part, index) =>
    part === '[redacted]' ? (
      <span key={index} className="mono error-redacted">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

export function ViewAll({ onClick }: { onClick: () => void }): React.ReactElement {
  return (
    <button type="button" className="card__link" onClick={onClick}>
      View all <Icon name="arrow-right" size={14} />
    </button>
  )
}
