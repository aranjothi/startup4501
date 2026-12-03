const expressionNames = new Set(['browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'browDownLeft', 'browDownRight', 'cheekSquintLeft', 'cheekSquintRight', 'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight'])
const pointOK = point => Number.isFinite(point?.x) && Number.isFinite(point?.y) && Math.abs(point.x) <= 2 && Math.abs(point.y) <= 2
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const confidenceOK = value => Number.isFinite(value) && value >= .6 && value <= 1
const bodyPointOK = point => pointOK(point) && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1 && confidenceOK(point.visibility) && (point.presence === undefined || confidenceOK(point.presence))

// Aggregate online. Raw frames/landmarks are never part of a saved summary.
export function createVisualReplySession({ now = () => performance.now() } = {}) {
  let active = null, pending = null
  function cancel() { active = null; pending = null }
  function finish() {
    if (!active) return
    const a = active, durationMs = Math.max(0, now() - a.startedAt)
    const measured = a.samples >= 5 && durationMs >= 1000 && a.coveredMs / durationMs >= .35 && (a.faces >= 3 || a.hands >= 3)
    const expressionRanges = [...a.expressions.values()].map(range => range.max - range.min)
    pending = { version: 1, status: measured ? 'measured' : 'insufficient', durationMs: Math.round(durationMs), samples: a.samples,
      faceVisiblePercent: a.samples ? Math.round(a.faces / a.samples * 100) : 0,
      handsVisiblePercent: a.samples ? Math.round(a.hands / a.samples * 100) : 0,
      bodyVisiblePercent: a.samples ? Math.round(a.bodies / a.samples * 100) : 0,
      bodySamples: a.bodies, bodyMovementPairs: a.bodyPairs,
      handMovement: a.handPairs < 3 ? 'unobserved' : a.movingPairs >= 3 ? 'observed' : 'little',
      facialMovement: a.expressionFrames < 3 ? 'unobserved' : expressionRanges.some(range => range >= .18) ? 'observed' : 'little',
      headMovement: a.headPairs < 3 ? 'unobserved' : a.movingHeadPairs >= 3 ? 'observed' : 'little',
      bodyMovement: a.bodyPairs < 3 ? 'unobserved' : a.movingBodyPairs >= 3 ? 'observed' : 'little',
      // Continuous counterparts of the three buckets above, for scoreAdequacy (adequacy.js) to weigh rather than threshold.
      handMovementRatio: a.handPairs >= 3 ? Math.round(a.movingPairs / a.handPairs * 100) / 100 : 0,
      facialExpressionRange: a.expressionFrames >= 3 && expressionRanges.length ? Math.round(Math.max(...expressionRanges) * 100) / 100 : 0,
      headMovementRatio: a.headPairs >= 3 ? Math.round(a.movingHeadPairs / a.headPairs * 100) / 100 : 0,
      bodyMovementRatio: a.bodyPairs >= 3 ? Math.round(a.movingBodyPairs / a.bodyPairs * 100) / 100 : 0,
    }
    active = null
  }
  return {
    status(status, reason) {
      if (status === 'requesting' || reason === 'cancel' || reason === 'error') { cancel(); return }
      if (status === 'recording' && !active) {
        pending = null
        active = { startedAt: now(), samples: 0, faces: 0, hands: 0, bodies: 0, coveredMs: 0, previousAt: null, previousHands: new Map(), handPairs: 0, movingPairs: 0, expressions: new Map(), expressionFrames: 0, previousHead: null, headPairs: 0, movingHeadPairs: 0, previousBody: null, bodyPairs: 0, movingBodyPairs: 0 }
      }
      if (status === 'transcribing' || (status === 'idle' && reason === 'complete')) finish()
    },
    sample(observation) {
      if (!active || !Number.isFinite(observation.timestamp)) return
      const a = active, timestamp = observation.timestamp
      if (timestamp < a.startedAt || (a.previousAt !== null && timestamp <= a.previousAt)) return
      const dt = a.previousAt === null ? 0 : timestamp - a.previousAt
      if (dt > 0 && dt <= 600) a.coveredMs += Math.min(dt, 250)
      a.samples++
      const faceVisible = observation.faceLandmarks?.some(face => face.some(pointOK))
      if (faceVisible) {
        a.faces++
        let expressionSeen = false
        for (const category of observation.faceBlendshapes?.[0]?.categories ?? []) {
          if (!expressionNames.has(category.categoryName) || !Number.isFinite(category.score) || category.score < 0 || category.score > 1) continue
          const range = a.expressions.get(category.categoryName) ?? { min: 1, max: 0 }
          range.min = Math.min(range.min, category.score); range.max = Math.max(range.max, category.score)
          a.expressions.set(category.categoryName, range); expressionSeen = true
        }
        if (expressionSeen) a.expressionFrames++
        // Head-position drift between outer eye corners stays separate from
        // the actual shoulder movement measured from body pose below.
        const face = observation.faceLandmarks[0]
        const head = [33, 263].map(i => face[i])
        if (head.every(pointOK)) {
          const center = { x: (head[0].x + head[1].x) / 2, y: (head[0].y + head[1].y) / 2 }
          const scale = Math.max(.03, distance(head[0], head[1]))
          if (a.previousHead && dt > 0 && dt <= 600) {
            const movement = distance(center, a.previousHead.center) / Math.max(scale, a.previousHead.scale)
            if (movement <= 3) { a.headPairs++; if (movement >= .12) a.movingHeadPairs++ }
          }
          a.previousHead = { center, scale }
        } else a.previousHead = null
      } else a.previousHead = null
      const shoulders = [11, 12].map(index => observation.poseLandmarks?.[0]?.[index])
      const bodyVisible = shoulders.every(bodyPointOK)
      const bodyWidth = bodyVisible ? distance(...shoulders) : 0
      if (bodyVisible && bodyWidth >= .08 && bodyWidth <= 1) {
        a.bodies++
        const center = { x: (shoulders[0].x + shoulders[1].x) / 2, y: (shoulders[0].y + shoulders[1].y) / 2 }
        const horizontalSpan = shoulders[1].x - shoulders[0].x
        if (a.previousBody && dt > 0 && dt <= 600) {
          const previous = a.previousBody, scale = Math.max(bodyWidth, previous.scale)
          const shifts = shoulders.map((point, index) => distance(point, previous.shoulders[index]) / scale)
          const movement = Math.max(distance(center, previous.center) / scale, (shifts[0] + shifts[1]) / 2)
          const sameOrder = horizontalSpan * previous.horizontalSpan > 0
          const stableScale = scale / Math.min(bodyWidth, previous.scale) <= 2
          // Corresponding endpoints capture a shoulder roll/turn even when the
          // torso center stays still. Swaps and abrupt tracking jumps are unknown.
          if (sameOrder && stableScale && shifts.every(shift => shift <= 1)) { a.bodyPairs++; if (movement >= .08) a.movingBodyPairs++ }
        }
        a.previousBody = { center, scale: bodyWidth, horizontalSpan, shoulders: shoulders.map(({ x, y }) => ({ x, y })) }
      } else a.previousBody = null
      const currentHands = new Map()
      let handsVisible = false
      for (const [index, points] of (observation.handLandmarks ?? []).entries()) {
        const palm = [0, 5, 9, 13, 17].map(i => points[i])
        if (!palm.every(pointOK)) continue
        handsVisible = true
        const label = observation.handedness?.[index]?.[0]
        if (!['Left', 'Right'].includes(label?.categoryName) || label.score < .5) continue
        const center = { x: palm.reduce((sum, p) => sum + p.x, 0) / 5, y: palm.reduce((sum, p) => sum + p.y, 0) / 5 }
        const scale = Math.max(.03, distance(points[0], points[9]), distance(points[5], points[17]))
        const previous = a.previousHands.get(label.categoryName)
        if (previous && dt > 0 && dt <= 600) {
          const movement = distance(center, previous.center) / Math.max(scale, previous.scale)
          if (movement <= 3) { a.handPairs++; if (movement >= .12) a.movingPairs++ }
        }
        currentHands.set(label.categoryName, { center, scale })
      }
      if (handsVisible) a.hands++
      a.previousHands = currentHands; a.previousAt = timestamp
    },
    take() { const result = pending; pending = null; return result },
    cancel,
  }
}
