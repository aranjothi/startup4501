import { WEIGHTS, BIAS } from './adequacyModel.js'
import { FEATURE_ORDER, handMovementFit, headMovementFit } from './adequacyFeatures.js'

const sigmoid = z => 1 / (1 + Math.exp(-z))

function featureValue(name, summary) {
  switch (name) {
    case 'faceVisible': return summary.faceVisiblePercent / 100
    case 'faceExpressionObserved': return summary.facialMovement === 'unobserved' ? 0 : 1
    case 'facialExpressionRange': return summary.facialExpressionRange ?? 0
    case 'handsVisible': return summary.handsVisiblePercent / 100
    case 'handMovementObserved': return summary.handMovement === 'unobserved' ? 0 : 1
    case 'handMovementFit': return summary.handMovement === 'unobserved' ? 0 : handMovementFit(summary.handMovementRatio ?? 0)
    case 'headMovementObserved': return summary.headMovement === 'unobserved' ? 0 : 1
    case 'headMovementFit': return summary.headMovement === 'unobserved' ? 0 : headMovementFit(summary.headMovementRatio ?? 0)
    default: return 0
  }
}

// Experimental: trained on synthetic feature data only (see
// scripts/train-body-language-model.mjs), not on recorded body language.
// Returns null when the reply wasn't measured well enough to score at all.
export function scoreAdequacy(summary) {
  if (summary?.status !== 'measured') return null
  const z = FEATURE_ORDER.reduce((sum, name, i) => sum + featureValue(name, summary) * WEIGHTS[i], BIAS)
  const probability = sigmoid(z)
  return { probability: Math.round(probability * 100) / 100, label: probability >= .5 ? 'engaged' : 'developing' }
}
