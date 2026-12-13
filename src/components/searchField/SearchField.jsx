import { useEffect } from 'react'
import toast from 'react-hot-toast'
import { IoClose, IoMic, IoMicOutline, IoSearchOutline } from 'react-icons/io5'
import useVoiceSearch from '../../hooks/useVoiceSearch'
import './style.scss'

/**
 * Pill-shaped search box with a clear button and, in browsers that can listen, a mic that fills the box with
 * what was said. The parent keeps the text (`value` / `onValueChange`), so typing and speaking behave the same.
 */
const SearchField = ({ value, onValueChange, placeholder, label = placeholder, className = '' }) => {
  const voice = useVoiceSearch(onValueChange)

  useEffect(() => {
    if (voice.error) toast.error(voice.error, { id: 'voice-search' })
  }, [voice.error])

  const classes = ['searchField', voice.supported && 'searchField--voice', voice.listening && 'isListening', className].filter(Boolean).join(' ')
  return (
    <label className={classes}>
      <IoSearchOutline aria-hidden="true" />
      <input
        type="search"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        placeholder={voice.listening ? 'Listening…' : placeholder}
        aria-label={label}
      />
      {value && (
        <button type="button" className="searchField__clear" aria-label="Clear search" onClick={() => onValueChange('')}>
          <IoClose />
        </button>
      )}
      {voice.supported && (
        <button
          type="button"
          className="searchField__mic"
          aria-label={voice.listening ? 'Stop listening' : 'Search by voice'}
          aria-pressed={voice.listening}
          onClick={voice.toggle}
        >
          {voice.listening ? <IoMic /> : <IoMicOutline />}
        </button>
      )}
    </label>
  )
}

export default SearchField
