import { useEffect, useState } from 'react'
import { useHeadset } from '../scene/Headset'

export function HeadsetButton() {
  const { status, toggle } = useHeadset()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (status !== 'error') return
    setFailed(true)
    const timer = window.setTimeout(() => setFailed(false), 4500)
    return () => window.clearTimeout(timer)
  }, [status])
  if (status === 'hidden') return null
  const label = status === 'active' ? 'Quitter le casque VR' : 'Visiter avec un casque VR'
  return <>
    <button className="icon-btn" type="button" onClick={toggle} disabled={status === 'opening'}
      aria-label={label} title={label + ' · Gâchette pour changer de salle'}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 5h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-2.5c-2.5 0-2.5-3-4.5-3s-2 3-4.5 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z"/>
        <circle cx="7.5" cy="12" r="2"/><circle cx="16.5" cy="12" r="2"/>
      </svg>
    </button>
    {status === 'error' && failed && <span className="toast is-shown" role="alert">Impossible d’ouvrir le casque. La visite à l’écran reste disponible.</span>}
  </>
}
