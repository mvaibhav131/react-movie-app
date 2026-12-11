import { useEffect, useRef, useState } from 'react'

/** Two-step button: the first press arms it, the second performs the destructive action. */
const ConfirmButton = ({ label, onConfirm, disabled = false }) => {
  const [armed, setArmed] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      type="button"
      disabled={disabled}
      className={`btn btn--sm ${armed ? 'btn--primary' : 'btn--outline'}`}
      onClick={() => {
        if (armed) {
          clearTimeout(timer.current)
          setArmed(false)
          onConfirm()
          return
        }
        setArmed(true)
        timer.current = setTimeout(() => setArmed(false), 4000)
      }}
    >
      {armed ? 'Press again to confirm' : label}
    </button>
  )
}

export default ConfirmButton
