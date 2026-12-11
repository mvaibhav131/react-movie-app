import { useRef } from 'react'
import './style.scss'

/**
 * Tab strip following the WAI-ARIA tabs pattern: arrow keys, Home and End move between tabs and only the selected tab is
 * in the tab order. The matching panel needs role="tabpanel", id={`${idPrefix}-panel`} and aria-labelledby={`${idPrefix}-tab-${value}`}.
 * `tabs` is [{ id, label, count? }].
 */
const TabList = ({ tabs, value, onChange, label, idPrefix, className = '' }) => {
  const refs = useRef({})

  const select = (index) => {
    const next = tabs[(index + tabs.length) % tabs.length]
    onChange(next.id)
    refs.current[next.id]?.focus()
  }

  const onKeyDown = (event, index) => {
    const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key]
    if (target === undefined) return
    event.preventDefault()
    select(target)
  }

  return (
    <div className={`chipRow ${className}`.trim()} role="tablist" aria-label={label}>
      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          ref={(node) => {
            refs.current[tab.id] = node
          }}
          type="button"
          role="tab"
          id={`${idPrefix}-tab-${tab.id}`}
          aria-selected={value === tab.id}
          aria-controls={`${idPrefix}-panel`}
          tabIndex={value === tab.id ? 0 : -1}
          className="chip"
          onClick={() => onChange(tab.id)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >
          {tab.label}
          {tab.count != null && <span className="tabList__count">{tab.count}</span>}
        </button>
      ))}
    </div>
  )
}

export default TabList
