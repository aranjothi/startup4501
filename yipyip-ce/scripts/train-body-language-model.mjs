// Trains the Stage 3 body-language adequacy classifier on synthetic feature
// data (no recorded video/landmarks exist to train on yet). Run with:
//   node scripts/train-body-language-model.mjs
// Regenerates src/visual/adequacyModel.js. See that file's header for the
// caveats this implies for anything built on top of its output.
import { writeFileSync } from 'node:fs'
import { FEATURE_ORDER, handMovementFit, headMovementFit } from '../src/visual/adequacyFeatures.js'

function mulberry32(seed) {
  let a = seed
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeGaussian(rng) {
  return (mean, std) => {
    const u1 = Math.max(rng(), Number.EPSILON), u2 = rng()
    return mean + std * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
  }
}

const clip = (value, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, value))

function sample(rng, gauss, label) {
  const bernoulli = p => (rng() < p ? 1 : 0)
  let faceVisible, faceExpressionObserved, facialExpressionRange, handsVisible, handMovementObserved, handMovementRatio, headMovementObserved, headMovementRatio
  if (label === 1) {
    // Adequate: facing the camera, animated expression, hands either used
    // with purposeful (moderate) movement or naturally at rest, head/frame
    // position shifting a little (present and engaged) rather than frozen
    // or swaying a lot.
    faceVisible = clip(gauss(.9, .08))
    faceExpressionObserved = bernoulli(.9)
    facialExpressionRange = faceExpressionObserved ? clip(gauss(.28, .08), .03, 1) : 0
    const gestures = rng() < .8
    handsVisible = clip(gauss(gestures ? .65 : .15, gestures ? .15 : .1))
    handMovementObserved = bernoulli(handsVisible > .3 ? .85 : .1)
    handMovementRatio = handMovementObserved ? clip(gauss(.45, .15), .08, .88) : 0
    headMovementObserved = bernoulli(faceVisible > .5 ? .9 : .3)
    headMovementRatio = headMovementObserved ? clip(gauss(.28, .1), .03, .75) : 0
  } else {
    // Needs work: looking away often, flat (or occasionally tic-like)
    // affect, hands hidden/stiff or erratic rather than purposeful, head
    // either stiff/frozen or swaying/restless rather than mildly present.
    faceVisible = clip(gauss(.55, .2))
    faceExpressionObserved = bernoulli(.5)
    const tic = rng() < .15
    facialExpressionRange = faceExpressionObserved ? clip(gauss(tic ? .5 : .08, tic ? .1 : .05)) : 0
    handsVisible = clip(gauss(.25, .2))
    handMovementObserved = bernoulli(.4)
    const frozen = rng() < .6
    handMovementRatio = handMovementObserved ? clip(gauss(frozen ? .03 : .9, frozen ? .02 : .08)) : 0
    headMovementObserved = bernoulli(faceVisible > .5 ? .7 : .2)
    const headFrozen = rng() < .55
    headMovementRatio = headMovementObserved ? clip(gauss(headFrozen ? .02 : .75, headFrozen ? .02 : .15)) : 0
  }
  // Label noise: real adequacy judgments are fuzzy near the boundary.
  const trueLabel = rng() < .03 ? 1 - label : label
  const handFit = handMovementObserved ? handMovementFit(handMovementRatio) : 0
  const headFit = headMovementObserved ? headMovementFit(headMovementRatio) : 0
  return { features: [faceVisible, faceExpressionObserved, facialExpressionRange, handsVisible, handMovementObserved, handFit, headMovementObserved, headFit], label: trueLabel }
}

function buildDataset(rng, gauss, perClass) {
  const rows = []
  for (let i = 0; i < perClass; i++) { rows.push(sample(rng, gauss, 1)); rows.push(sample(rng, gauss, 0)) }
  for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]] }
  return rows
}

function sigmoid(z) { return 1 / (1 + Math.exp(-z)) }

function trainLogisticRegression(rows, { epochs = 4000, lr = .3, l2 = 1e-3 } = {}) {
  const dims = rows[0].features.length
  let weights = new Array(dims).fill(0), bias = 0
  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = new Array(dims).fill(0); let gradB = 0
    for (const row of rows) {
      const z = row.features.reduce((sum, x, i) => sum + x * weights[i], bias)
      const error = sigmoid(z) - row.label
      for (let i = 0; i < dims; i++) gradW[i] += error * row.features[i]
      gradB += error
    }
    for (let i = 0; i < dims; i++) weights[i] -= lr * (gradW[i] / rows.length + l2 * weights[i])
    bias -= lr * (gradB / rows.length)
  }
  return { weights, bias }
}

function evaluate(model, rows) {
  let correct = 0, logLoss = 0
  for (const row of rows) {
    const z = row.features.reduce((sum, x, i) => sum + x * model.weights[i], model.bias)
    const p = clip(sigmoid(z), 1e-7, 1 - 1e-7)
    if ((p >= .5 ? 1 : 0) === row.label) correct++
    logLoss += -(row.label * Math.log(p) + (1 - row.label) * Math.log(1 - p))
  }
  return { accuracy: correct / rows.length, logLoss: logLoss / rows.length }
}

const rng = mulberry32(20261202)
const gauss = makeGaussian(rng)
const trainRows = buildDataset(rng, gauss, 3000)
const testRows = buildDataset(rng, gauss, 500)
const model = trainLogisticRegression(trainRows)
const trainMetrics = evaluate(model, trainRows)
const testMetrics = evaluate(model, testRows)

console.log('Train:', trainMetrics)
console.log('Test:', testMetrics)
console.log('Weights:', model.weights.map(w => w.toFixed(4)), 'Bias:', model.bias.toFixed(4))

const out = `// GENERATED by scripts/train-body-language-model.mjs — do not hand-edit.
//
// Trained entirely on synthetic feature data (see the script for the
// generating distributions), not on recorded video or real users. No labeled
// corpus of real body language during speech was available (public datasets
// either use the wrong task, e.g. watching vs. speaking, or require
// per-author access with no confirmed turnaround). Treat this model's output
// as an encoded heuristic made smoother and probabilistic, not as something
// learned from real human behavior. Retrain against real labeled sessions
// before trusting this for anything beyond a rough, clearly-caveated signal.
//
// Synthetic held-out accuracy: ${(testMetrics.accuracy * 100).toFixed(1)}% (log loss ${testMetrics.logLoss.toFixed(3)}).
export const FEATURE_ORDER = ${JSON.stringify(FEATURE_ORDER)}
export const WEIGHTS = ${JSON.stringify(model.weights.map(w => Number(w.toFixed(6))))}
export const BIAS = ${Number(model.bias.toFixed(6))}
`
writeFileSync(new URL('../src/visual/adequacyModel.js', import.meta.url), out)
console.log('Wrote src/visual/adequacyModel.js')
