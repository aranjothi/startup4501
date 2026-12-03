// The guide is one connected head/neck/shoulder silhouette, mirrored safely
// around its center. Its bounds are a positioning aid, not a pixel-perfect
// stencil: jaw shape, hair, clothing, and a seated waist vary between people.
export const FRAMING_CUTOUT = {
  path: 'M .5 .035 C .365 .035 .305 .13 .305 .285 C .305 .41 .335 .50 .40 .545 L .40 .575 C .35 .595 .265 .60 .19 .635 C .105 .675 .055 .735 .055 .825 L .075 .975 Q .5 1 .925 .975 L .945 .825 C .945 .735 .895 .675 .81 .635 C .735 .60 .65 .595 .60 .575 L .60 .545 C .665 .50 .695 .41 .695 .285 C .695 .13 .635 .035 .5 .035 Z',
  head: { cx: .5, cy: .33, rx: .25, ry: .31 },
  body: [[.34, .52], [.66, .52], [.96, .66], [.95, .99], [.05, .99], [.04, .66]],
  margin: .035,
}
const initialReason = 'Keep your head and shoulders in view.'
const pointOK = point => Number.isFinite(point?.x) && Number.isFinite(point?.y)
const confident = point => pointOK(point) && point.visibility >= .6 && (point.presence === undefined || point.presence >= .6)
const inCamera = point => point.x >= .015 && point.x <= .985 && point.y >= .015 && point.y <= .985
function inBody(point) {
  // A little edge tolerance avoids rejecting shoulders sitting on the line.
  const polygon = FRAMING_CUTOUT.body, margin = FRAMING_CUTOUT.margin
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j]
    if ((yi > point.y) !== (yj > point.y) && point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi) inside = !inside
    const dx = xj - xi, dy = yj - yi
    const t = Math.max(0, Math.min(1, ((point.x - xi) * dx + (point.y - yi) * dy) / (dx * dx + dy * dy)))
    if (Math.hypot(point.x - xi - t * dx, point.y - yi - t * dy) <= margin) return true
  }
  return inside
}
export function assessFraming(observation) {
  const face = observation?.faceLandmarks?.[0], pose = observation?.poseLandmarks?.[0]
  const fail = (reason, lossReason) => ({ ok: false, reason, lossReason })
  if (!face || face.length < 455 || ![10, 152, 234, 454].every(index => pointOK(face[index]))) return fail('Bring your whole head into view.', 'your head wasn’t fully visible')
  const points = face.filter(pointOK)
  const left = Math.min(...points.map(point => point.x)), right = Math.max(...points.map(point => point.x))
  const top = Math.min(...points.map(point => point.y)), bottom = Math.max(...points.map(point => point.y))
  if (points.some(point => !inCamera(point))) return fail('Bring your whole head into view.', 'your head wasn’t fully visible')
  const { cx, cy, rx, ry } = FRAMING_CUTOUT.head, margin = FRAMING_CUTOUT.margin
  // Use a generous face envelope instead of forcing all 478 landmarks into
  // a circle. In particular, a visible chin must not fail the old circle edge.
  if (left < cx - rx - margin || right > cx + rx + margin || top < cy - ry - margin || bottom > cy + ry + margin) return fail('Move your head toward the middle of the guide.', 'your head moved outside the guide')
  if (right - left < .07 || bottom - top < .11) return fail('Move a little closer to the camera.', 'you were too far from the camera')
  const shoulders = [pose?.[11], pose?.[12]]
  if (!shoulders.every(confident)) return fail('Show both shoulders in the camera.', 'your shoulders weren’t fully visible')
  if (!shoulders.every(inCamera) || !shoulders.every(inBody)) return fail('Move back a little so both shoulders fit.', 'your shoulders moved outside the guide')
  const shoulderY = Math.max(...shoulders.map(point => point.y))
  if (shoulderY > .82) return fail('Move back a little to show more of your upper body.', 'your upper body wasn’t fully visible')
  const span = Math.abs(shoulders[0].x - shoulders[1].x)
  if (span < .18 || shoulderY + .06 < bottom) return fail('Keep your head, shoulders, and upper chest in view.', 'your head and shoulders weren’t fully visible')
  // Hips/waist are deliberately not required: this is an upper-body check,
  // and seated callers commonly have no visible hip landmarks.
  return { ok: true, reason: '' }
}

// Recording failures are sticky and local. A brief missed frame is tolerated;
// neither a bad frame nor a camera interruption ever stops the user's speech.
export function createFramingSession({ now = () => performance.now() } = {}) {
  let phase, verified, framing, stableSince, lastAt, badSince, badReason, active, pending
  function reset() {
    phase = 'checking'; verified = false; framing = { ok: false, reason: initialReason, progress: 0 }
    stableSince = null; lastAt = null; badSince = null; badReason = ''; active = null; pending = null
  }
  reset()
  function failReply(time) {
    if (active && badSince !== null && time - badSince >= 500) active.reason ||= badReason
  }
  function unavailable(reason, time, lossReason = 'tracking paused while you were speaking') {
    badSince ??= time; badReason ||= lossReason
    failReply(time)
    framing = { ok: false, reason, progress: 0 }
    if (!verified) { stableSince = null; phase = 'checking' }
  }
  return {
    state: () => ({ phase, verified, framing: { ...framing } }),
    observe(observation, time = now()) {
      if (lastAt !== null && time - lastAt > 1000) {
        if (active) active.reason ||= 'tracking paused while you were speaking'
        stableSince = null; if (!verified) phase = 'checking'
      }
      lastAt = time
      const result = assessFraming(observation)
      if (!result.ok) { unavailable(result.reason, time, result.lossReason); return }
      failReply(time)
      badSince = null; badReason = ''
      if (active) active.samples++
      stableSince ??= time
      const elapsed = time - stableSince, progress = Math.min(1, elapsed / 1000)
      if (!verified) phase = elapsed >= 1700 ? 'ready' : elapsed >= 1000 ? 'success' : 'checking'
      framing = { ...result, progress }
    },
    gap(reason = 'Camera tracking paused. Check your framing.', time = now(), immediate = false) {
      const lossReason = /frames|stopped/i.test(reason) ? 'the camera stopped receiving frames' : 'tracking paused while you were speaking'
      unavailable(reason, time, lossReason)
      if (immediate && active) active.reason ||= lossReason
    },
    confirm() {
      if (phase !== 'ready' || !framing.ok || lastAt === null || now() - lastAt > 600) return false
      verified = true; return true
    },
    recheck() { verified = false; phase = 'checking'; stableSince = null; framing = { ...framing, progress: 0 } },
    voiceStatus(status, reason) {
      const time = now()
      if (status === 'requesting' || reason === 'cancel' || reason === 'error') { active = null; pending = null; return }
      if (status === 'recording' && !active) {
        pending = null; badSince = framing.ok ? null : time; badReason = framing.ok ? '' : framing.reason
        active = { samples: 0, reason: verified && framing.ok ? '' : 'your camera framing hadn’t been checked' }
      }
      if ((status === 'transcribing' || (status === 'idle' && reason === 'complete')) && active) {
        failReply(time)
        if (lastAt === null || time - lastAt > 1000 || !active.samples) active.reason ||= 'the camera stopped receiving frames'
        pending = { ok: !active.reason, reason: active.reason }
        active = null
      }
    },
    // Non-consuming: the framing result and summary can be read in either order.
    result: () => pending ? { ...pending } : null,
    reset,
  }
}
