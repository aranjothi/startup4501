// Shared between the offline trainer (scripts/train-body-language-model.mjs)
// and the live inference code (adequacy.js) so the two never drift apart.
export const FEATURE_ORDER = ['faceVisible', 'faceExpressionObserved', 'facialExpressionRange', 'handsVisible', 'handMovementObserved', 'handMovementFit', 'headMovementObserved', 'headMovementFit']

// A bump centered on a sweet spot, decaying toward either extreme. Both hand
// gesturing and head/frame movement read worse when frozen-still AND when
// erratic/excessive, not just "more is better" — a plain linear model can't
// represent that U-shape over the raw ratio, so this transform is the
// feature the model actually sees.
function bumpFit(ratio, center, width) { return Math.exp(-((ratio - center) ** 2) / (2 * width ** 2)) }
export function handMovementFit(ratio) { return bumpFit(ratio, .45, .25) }
// Head/frame movement (our proxy for upper-body movement; see summary.js)
// is naturally smaller in magnitude than hand gestures, so its sweet spot
// sits lower: some movement reads as present and engaged, a lot reads as
// swaying/restlessness.
export function headMovementFit(ratio) { return bumpFit(ratio, .3, .22) }
