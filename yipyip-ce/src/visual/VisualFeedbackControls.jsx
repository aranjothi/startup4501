import { FiEye, FiCamera } from 'react-icons/fi'

export default function VisualFeedbackControls({ enabled = false, disabled = false, onEnabled }) {
  return <details className="lesson-visual-options"><summary><FiEye aria-hidden="true" />Body language <span>(optional)</span></summary>
    <label className="demo-opt-in"><input type="checkbox" checked={enabled} disabled={disabled} onChange={event => onEnabled(event.target.checked)} />Visual feedback (camera)</label>
    <p className="panel-description">Check your framing first. Camera processing stays on this device; the preview hides afterward.</p>
  </details>
}

// The live feed belongs only to the framing dialog. Inference continues on the
// detached capture video, without a distracting preview during conversation.
export function VisualTrackingPreview({ enabled = false, onCameraToggle, visual = { status: 'off' }, disabled = false, recording = false }) {
  if (!enabled) return null
  const status = recording ? 'Visual check runs quietly during your reply.'
    : visual.verified && visual.framing?.ok ? 'Visual feedback ready · preview hidden'
      : 'Check your framing before the next voice reply.'
  return <section className="lesson-visual-tracking" aria-label="Visual tracking">
    <div><p role="status">{status}</p>
      <button type="button" className="lesson-text-button" disabled={disabled} onClick={onCameraToggle}><FiCamera aria-hidden="true" />{visual.status === 'error' ? 'Retry framing' : 'Check framing'}</button>
    </div>
  </section>
}
