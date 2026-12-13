import { useCallback, useEffect, useRef, useState } from 'react'

const recognitionClass = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null)

const BLOCKED = 'Microphone access is blocked. Allow it in your browser settings to search by voice.'
const MESSAGES = {
  'not-allowed': BLOCKED,
  'service-not-allowed': BLOCKED,
  'no-speech': 'Didn’t catch that. Tap the mic and say a title.',
  'audio-capture': 'No microphone was found on this device.',
  network: 'Voice search needs an internet connection.',
}

/** Speech from the microphone as search text: no trailing full stop or question mark, single spaces. */
export const spokenQuery = (text) =>
  String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.?!,;:]+$/, '')
    .trim()

/**
 * Voice input through the browser's speech recognition (Chrome, Edge, Safari; not Firefox, where `supported` is false).
 * `onTranscript(text, isFinal)` receives what was heard so far while the viewer is still speaking.
 * Indian English is the recognition language, as it copes best with Hindi and regional titles said aloud.
 */
export default function useVoiceSearch(onTranscript, { lang = 'en-IN' } = {}) {
  const Recognition = recognitionClass()
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(null)
  const callback = useRef(onTranscript)
  callback.current = onTranscript

  const stop = useCallback(() => active.current?.abort(), [])

  const start = useCallback(() => {
    if (!Recognition || active.current) return
    const recognition = new Recognition()
    recognition.lang = lang
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    recognition.onresult = (event) => {
      const results = Array.from(event.results)
      const text = spokenQuery(results.map((result) => result[0].transcript).join(' '))
      if (text) callback.current?.(text, !!results[results.length - 1]?.isFinal)
    }
    recognition.onerror = (event) => {
      if (event.error !== 'aborted') setError(MESSAGES[event.error] || 'Voice search stopped. Try again.')
    }
    recognition.onend = () => {
      active.current = null
      setListening(false)
    }
    setError('')
    try {
      recognition.start()
      active.current = recognition
      setListening(true)
    } catch {
      setError('Voice search could not start. Try again.')
    }
  }, [Recognition, lang])

  const toggle = useCallback(() => (active.current ? stop() : start()), [start, stop])

  useEffect(() => () => active.current?.abort(), [])

  return { supported: !!Recognition, listening, error, toggle, stop }
}
