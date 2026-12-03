import { useCallback, useEffect, useRef, useState } from 'react'
import { startVisualCapture } from './capture.js'
import { createVisualReplySession } from './summary.js'
import { paintTracking } from './overlay.js'
import { createFramingSession } from './framing.js'

export function useVisualFeedback(enabled, onSample = () => {}) {
  const [state, setState] = useState({ status: 'off', error: '', handsVisible: null })
  const [attempt, setAttempt] = useState(0)
  const capture = useRef(null), preview = useRef(null), recording = useRef(false), sampleCallback = useRef(onSample)
  const overlay = useRef(null), lastPreview = useRef(null), reply = useRef(null), enabledRef = useRef(enabled)
  const framingSession = useRef(null)
  reply.current ??= createVisualReplySession()
  framingSession.current ??= createFramingSession()
  const [verification, setVerification] = useState(() => framingSession.current.state())
  enabledRef.current = enabled
  sampleCallback.current = onSample
  useEffect(() => {
    if (!enabled) { reply.current.cancel(); framingSession.current.reset(); setVerification(framingSession.current.state()); lastPreview.current = null; setState({ status: 'off', error: '', handsVisible: null }); return }
    framingSession.current.recheck()
    framingSession.current.gap('Fit your head, shoulders and upper body in the outline.')
    setVerification(framingSession.current.state())
    const session = startVisualCapture({ onState: setState,
      onSample: value => { reply.current.sample(value); sampleCallback.current(value) },
      onObservation: value => { framingSession.current.observe(value, value.timestamp); setVerification(framingSession.current.state()) },
      onGap: value => { framingSession.current.gap(value.reason, value.timestamp, value.immediate); setVerification(framingSession.current.state()) },
      onPreview: value => { lastPreview.current = value; paintTracking(overlay.current, value) },
    })
    capture.current = session
    session.attach(preview.current); session.setRecording(recording.current)
    if (recording.current) { reply.current.status('recording'); framingSession.current.voiceStatus('recording') }
    return () => { session.stop(); capture.current = null; paintTracking(overlay.current, null) }
  }, [enabled, attempt])
  const previewRef = useCallback(node => { preview.current = node; capture.current?.attach(node) }, [])
  const overlayRef = useCallback(node => { overlay.current = node; paintTracking(node, lastPreview.current) }, [])
  const onVoiceStatus = useCallback((status, reason) => {
    recording.current = status === 'recording'
    if (enabledRef.current) { reply.current.status(status, reason); framingSession.current.voiceStatus(status, reason) }
    else { reply.current.cancel(); framingSession.current.reset() }
    capture.current?.setRecording(recording.current)
  }, [])
  const takeSummary = useCallback(() => {
    const summary = reply.current.take()
    return enabledRef.current && framingSession.current.result()?.ok ? summary : null
  }, [])
  const takeFramingResult = useCallback(() => enabledRef.current ? framingSession.current.result() : null, [])
  const confirmFraming = useCallback(() => {
    if (!enabledRef.current) return false
    const result = framingSession.current.confirm()
    setVerification(framingSession.current.state())
    return result
  }, [])
  const recheckFraming = useCallback(() => { framingSession.current.recheck(); setVerification(framingSession.current.state()) }, [])
  return { ...state, ...verification, previewRef, overlayRef, onVoiceStatus, takeSummary, takeFramingResult, confirmFraming, recheckFraming, retry: () => setAttempt(value => value + 1) }
}
