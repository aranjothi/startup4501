// Synthetic observations only in the explicit visual-test build. They validate
// UI flow and cleanup, not physical-camera accuracy.
export async function loadVisualDetector() {
  let frame = 0, speechAt = null
  const record = () => { speechAt = performance.now() }
  window.addEventListener('yipyip-test-voice-start', record)
  const loseFraming = new URLSearchParams(location.search).has('framingloss')
  return {
    close() { window.removeEventListener('yipyip-test-voice-start', record) },
    async detect(_, timestamp) {
      frame++
      const elapsed = speechAt === null ? 0 : timestamp - speechAt
      const shoulderOutside = loseFraming && elapsed > 200 && elapsed < 1700
      const pose = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: .99, presence: .99 }))
      pose[11] = { x: .28, y: .56, visibility: .99 }; pose[12] = { x: shoulderOutside ? .98 : .72, y: .56, visibility: .99 }
      pose[23] = { x: .36, y: .87, visibility: .99 }; pose[24] = { x: .64, y: .87, visibility: .99 }
      return {
        faceLandmarks: [Array.from({ length: 478 }, (_, i) => ({ x: .5 + .10 * Math.cos(i / 478 * Math.PI * 2), y: .25 + .13 * Math.sin(i / 478 * Math.PI * 2) }))],
        poseLandmarks: [pose],
        faceBlendshapes: [{ categories: [{ categoryName: 'browInnerUp', score: frame % 2 ? .15 : .5 }] }],
        handLandmarks: [Array.from({ length: 21 }, (_, i) => ({ x: .2 + (frame % 2 ? .03 : 0) + (i % 5) * .02, y: .6 + Math.floor(i / 5) * .02 }))],
        handedness: [[{ categoryName: 'Left', score: .99 }]],
      }
    },
  }
}
