import { useState } from 'react'
import yipyipLogo from '../assets/ui/yipyip_logo.png'
import './PopupToggle.css'

// Split out so the open-and-close flow is testable as a plain function, without mounting a React tree.
export function openPanel({ onError, open = () => chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT }), onOpened = () => window.close() } = {}) {
  return open().then(onOpened).catch(err => onError(err.message))
}

export default function PopupToggle() {
  const [error, setError] = useState('')
  return <main className="popup-root conversation-popup">
    <div className="popup-pill popup-header"><img src={yipyipLogo} alt="" className="popup-logo-img" /><span className="popup-logo">YipYip</span></div>
    <button className="popup-practice-button" onClick={() => openPanel({ onError: setError })}>Open YipYip</button>
    {error && <p className="popup-error" role="alert">{error}</p>}
  </main>
}
