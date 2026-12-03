// Local, observation-based practice suggestions. These describe visible motion;
// they do not infer emotion, confidence, intent, or whether a gesture fit speech.
export function buildVisualCoaching(summary) {
  if (summary?.version !== 1 || summary.status !== 'measured') return []
  const hands = summary.handMovement === 'observed'
    ? summary.handMovementRatio >= .75
      ? ['Your hands moved often while in view.', 'Pause your hands between points; use one gesture for emphasis.']
      : ['Your hands moved as you spoke.', 'Match one small gesture to the point you want to emphasise.']
    : summary.handMovement === 'little'
      ? ['Your hands stayed mostly still while tracked.', 'Try one small gesture to emphasise a key point.']
      : ['Your hands weren’t visible long enough to assess.', 'Bring your hands into view and try one small gesture to emphasise a key point.']
  const body = summary.bodyMovement === 'observed'
    ? summary.bodyMovementRatio >= .6
      ? ['Your upper body shifted often while tracked.', 'Try a steady starting position, then move to emphasise a point.']
      : ['Your upper body shifted in the tracked moments.', 'Return to a comfortable position between points.']
    : summary.bodyMovement === 'little'
      ? ['Your upper body stayed fairly steady.', 'Keep a comfortable base; move when it supports your point.']
      : ['There wasn’t enough shoulder tracking to assess body movement.', 'Keep both shoulders visible for your next take.']
  const face = summary.facialMovement === 'observed'
    ? ['Your expression varied during this reply.', 'Let expression changes follow the meaning of your words.']
    : summary.facialMovement === 'little'
      ? ['Your expression changed very little during this reply.', 'Try a small expression change when it fits your words.']
      : ['There wasn’t enough face data to assess expression changes.', 'Face the camera in even light for the next take.']
  return [['Hands', hands], ['Upper body', body], ['Face', face]].map(([label, [observation, tip]]) => ({ label, observation, tip }))
}

// Select a short takeaway for the same What worked / Try next feedback as the
// user's words. Missing camera data is not evidence of absent movement.
export function buildDeliveryFeedback(summary, omission) {
  const feedback = { strength: [], next: [], note: null }
  if (omission?.reason) return { ...feedback, note: `Camera feedback wasn’t used for this reply because ${omission.reason}.` }
  if (summary?.version !== 1) return feedback
  if (summary.status !== 'measured') return { ...feedback, note: 'Camera tracking was too brief to assess this reply. Keep your face and shoulders in view for your next take.' }
  const [hands, body, face] = buildVisualCoaching(summary)
  if (summary.handMovement === 'observed' && !(summary.handMovementRatio >= .75)) feedback.strength.push(hands.observation)
  else if (summary.bodyMovement === 'little') feedback.strength.push(body.observation)
  else if (summary.facialMovement === 'observed') feedback.strength.push(face.observation)
  if (['little', 'unobserved'].includes(summary.handMovement)) feedback.next.push(hands.tip)
  if (summary.bodyMovement === 'observed' && summary.bodyMovementRatio >= .6) feedback.next.push(body.tip)
  if (summary.facialMovement === 'little') feedback.next.push(face.tip)
  if (!feedback.next.length && summary.handMovement === 'observed') feedback.next.push(hands.tip)
  feedback.next = feedback.next.slice(0, 2)
  return feedback
}
