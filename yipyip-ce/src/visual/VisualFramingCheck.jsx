import { useEffect, useId, useRef } from 'react'
import { FiArrowLeft, FiCheck, FiCamera, FiRotateCcw } from 'react-icons/fi'
import { FRAMING_CUTOUT } from './framing.js'
import './VisualFramingCheck.css'

export default function VisualFramingCheck({ open = true, mode = 'setup', phase = 'checking', framing = {}, visual = {}, reason, busy = false, onBack, onContinue, onRetryReply, onKeepReply }) {
  const dialog = useRef(null)
  const id = useId()
  const titleId = `${id}-title`, descriptionId = `${id}-description`, maskId = `${id}-cutout`
  const ready = phase === 'ready'
  const matched = phase === 'success' || ready
  const reply = mode === 'reply'
  const progress = Math.min(1, Math.max(0, Number(framing.progress) || 0))
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement
    const first = dialog.current?.querySelector('button:not(:disabled)')
    const target = first || dialog.current
    target?.focus()
    return () => { if (previous?.isConnected) previous.focus?.() }
  }, [open])
  function keyboard(event) {
    if (event.key === 'Escape') { event.preventDefault(); if (!busy) onBack?.(); return }
    if (event.key !== 'Tab') return
    const actions = [...dialog.current.querySelectorAll('button:not(:disabled)')]
    if (!actions.length) { event.preventDefault(); dialog.current.focus(); return }
    const first = actions[0], last = actions.at(-1)
    if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus() }
  }
  if (!open) return null
  const lostReason = String(reason || 'your head, shoulders, or upper body moved out of view').replace(/[.!]+$/, '')
  const hint = visual.error || (matched ? 'Great, you’re in frame!' : visual.status === 'loading' ? 'Starting your camera…' : framing.reason || 'Keep your head and shoulders in view. Hold still for a moment.')
  const silhouette = FRAMING_CUTOUT.path
  return <div className="visual-framing-backdrop">
    <section className="visual-framing-card" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descriptionId} aria-busy={busy || undefined} tabIndex={-1} ref={dialog} onKeyDown={keyboard}>
      <button type="button" className="visual-framing-back" onClick={onBack} disabled={busy}><FiArrowLeft aria-hidden="true" />Back</button>
      <h2 id={titleId}>{reply ? 'Let’s find your frame again' : 'Let’s get you in frame'}</h2>
      <p id={descriptionId}>{reply ? `Visual feedback wasn’t saved for this reply because ${lostReason}.` : 'Keep your head and shoulders in view.'}</p>
      <div className={`visual-framing-camera${matched ? ' is-matched' : ''}`} data-phase={phase} style={{ aspectRatio: `${visual.videoWidth || 640} / ${visual.videoHeight || 480}` }}>
        <video ref={visual.previewRef} autoPlay muted playsInline aria-label="Live mirrored camera preview" />
        <svg className="visual-framing-cutout" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
          <defs><mask id={maskId}><rect width="1" height="1" fill="white" /><path d={silhouette} fill="black" /></mask></defs>
          <rect width="1" height="1" className="visual-framing-tint" mask={`url(#${maskId})`} />
          <path d={silhouette} className="visual-framing-outline" />
        </svg>
        {matched && <span className="visual-framing-check" data-phase={phase} aria-hidden="true"><FiCheck /></span>}
        {visual.status === 'loading' && <span className="visual-framing-camera-label"><FiCamera aria-hidden="true" />Starting camera</span>}
      </div>
      <p className={`visual-framing-status${matched ? ' is-matched' : ''}`} role={visual.error ? 'alert' : 'status'}>{hint}</p>
      <div className="visual-framing-progress" role="progressbar" aria-label="Framing check" aria-valuemin={0} aria-valuemax={100} aria-valuenow={matched ? 100 : Math.round(progress * 100)}><span style={{ width: `${matched ? 100 : progress * 100}%` }} /></div>
      {visual.error && <button type="button" className="visual-framing-camera-retry" disabled={busy} onClick={visual.retry}><FiRotateCcw aria-hidden="true" />Retry camera</button>}
      <div className="visual-framing-actions">
        {reply ? <>
          <button type="button" className="panel-action visual-framing-retry-reply" disabled={!ready || busy} onClick={onRetryReply}><FiRotateCcw aria-hidden="true" />Try reply again</button>
          <button type="button" className="visual-framing-keep" disabled={busy} onClick={onKeepReply}>Keep reply without visuals</button>
        </> : <button type="button" className="panel-action visual-framing-continue" disabled={!ready || busy} onClick={onContinue}>{ready ? <FiCheck aria-hidden="true" /> : null}Continue</button>}
      </div>
    </section>
  </div>
}
