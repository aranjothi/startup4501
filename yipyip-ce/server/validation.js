import { getLesson } from '../src/lessons/catalog.js'
import { validEngagement, conversationOutcome, ENGAGEMENT_VERSION } from '../src/lessons/engagement.js'

function validTranscript(messages, lesson) {
  if (!Array.isArray(messages) || messages.length < 2 || messages.length > 18) return false
  for (let i = 0; i < messages.length; i++) {
    const message = messages[i]
    if (message.role !== (i % 2 === 0 ? 'assistant' : 'user') || typeof message.content !== 'string' || !message.content.trim() || message.content.length > 4000) return false
  }
  return messages[0].content === lesson.opening
}
function mapMessages(messages) {
  return messages.map(({ role, content, source }) => ({ role, content, ...(role === 'user' ? { source: source === 'voice' ? 'voice' : 'typed' } : {}) }))
}
function requestedLesson(body) {
  const lesson = getLesson(body?.lessonId)
  if (!lesson) throw new Error('INVALID_CONVERSATION')
  return { ...lesson, learnerLevel: ['starting', 'building', 'confident'].includes(body.confidence) ? body.confidence : 'starting' }
}
export function validateRequest(body) {
  const lesson = requestedLesson(body)
  if (!validTranscript(body.messages, lesson) || body.messages.at(-1).role !== 'user') throw new Error('INVALID_CONVERSATION')
  return { lesson, messages: mapMessages(body.messages) }
}
// A completed attempt's transcript ends on the partner's closing reply, not a user turn.
export function validateSummaryRequest(body) {
  const lesson = requestedLesson(body)
  if (!validTranscript(body.messages, lesson)) throw new Error('INVALID_CONVERSATION')
  return { lesson, messages: mapMessages(body.messages) }
}
export const TURN_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['topicId', 'reply', 'feedback', 'engagement'],
  properties: {
    topicId: { type: 'string' }, reply: { type: 'string' },
    engagement: { type: 'object', additionalProperties: false, required: ['latest', 'previous'], properties: { latest: { type: 'string', enum: ['engaged', 'off_topic', 'blocking'] }, previous: { type: 'string', enum: ['none', 'engaged', 'off_topic', 'blocking'] } } },
    feedback: { type: 'object', additionalProperties: false, required: ['strength', 'improvement', 'suggestion', 'evidenceQuote'], properties: Object.fromEntries(['strength', 'improvement', 'suggestion', 'evidenceQuote'].map(key => [key, { type: 'string' }])) },
  },
}
export const REVIEW_SCHEMA = { type: 'object', additionalProperties: false, required: ['approved', 'errors', 'engagement'], properties: { approved: { type: 'boolean' }, errors: { type: 'array', items: { type: 'string' } }, engagement: TURN_SCHEMA.properties.engagement } }
export function validateTurn(candidate, lesson, userText, userTurns = 1) {
  const errors = []
  if (!candidate || candidate.topicId !== lesson.topicId) errors.push('WRONG_TOPIC')
  if (typeof candidate?.reply !== 'string' || !candidate.reply.trim() || candidate.reply.length > 320) errors.push('INVALID_REPLY')
  for (const field of ['strength', 'improvement', 'suggestion', 'evidenceQuote']) {
    if (typeof candidate?.feedback?.[field] !== 'string' || !candidate.feedback[field].trim() || candidate.feedback[field].length > (field === 'evidenceQuote' ? 120 : 160)) errors.push(`INVALID_${field.toUpperCase()}`)
  }
  if (candidate?.feedback?.evidenceQuote && !userText.includes(candidate.feedback.evidenceQuote)) errors.push('UNSUPPORTED_QUOTE')
  if (!validEngagement(candidate?.engagement, userTurns)) errors.push('INVALID_ENGAGEMENT')
  const feedback = Object.values(candidate?.feedback ?? {}).join(' ')
  if (/\b(your|you have|you showed)\s+(eye contact|posture|facial expression|body language)\b/i.test(feedback)) errors.push('UNSUPPORTED_VISUAL_CLAIM')
  return errors
}

export const SUMMARY_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['overview', 'strength', 'improvement'],
  properties: Object.fromEntries(['overview', 'strength', 'improvement'].map(key => [key, { type: 'string' }])),
}
export const SUMMARY_REVIEW_SCHEMA = { type: 'object', additionalProperties: false, required: ['approved', 'errors'], properties: { approved: { type: 'boolean' }, errors: { type: 'array', items: { type: 'string' } } } }
export function validateSummary(candidate) {
  const errors = []
  for (const field of ['overview', 'strength', 'improvement']) {
    if (typeof candidate?.[field] !== 'string' || !candidate[field].trim() || candidate[field].length > 200) errors.push(`INVALID_${field.toUpperCase()}`)
  }
  const text = Object.values(candidate ?? {}).filter(value => typeof value === 'string').join(' ')
  if (/\b(your|you have|you showed)\s+(eye contact|posture|facial expression|body language)\b/i.test(text)) errors.push('UNSUPPORTED_VISUAL_CLAIM')
  return errors
}
// Mirrors generateValidatedTurn's generate-then-independently-review loop, for
// the holistic end-of-lesson summary instead of a single conversation turn.
export async function generateValidatedSummary({ lesson, messages, generate, evaluate }) {
  let errors = [], candidate
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      candidate = await generate({ lesson, messages, candidate, errors })
      errors = validateSummary(candidate)
      if (!errors.length) {
        const review = await evaluate({ lesson, messages, candidate })
        if (!Array.isArray(review?.errors)) errors = ['INVALID_REVIEW_ERRORS']
        else if (review?.approved !== true || review.errors.length) errors = review.errors.length ? review.errors : ['REVIEW_REJECTED']
      }
      if (!errors.length) return { ...candidate, validation: { approved: true, attempts: attempt } }
    } catch (error) {
      if (['AI_UNAVAILABLE', 'AI_NOT_CONFIGURED'].includes(error.message)) throw error
      errors = ['INVALID_MODEL_OUTPUT']
    }
  }
  throw new Error('VALIDATION_FAILED')
}

function reviewedSetback(lesson, messages, engagement) {
  const text = messages.at(-1).content.trim()
  const quote = text.slice(0, 120)
  const paused = conversationOutcome(engagement) === 'paused'
  // These strings are application copy, not rejected model feedback. The
  // independent review supplies only validated classification enums.
  return {
    topicId: lesson.topicId, engagement,
    reply: paused ? 'This practice conversation has paused.' : 'Could you share one detail that answers my question?',
    feedback: {
      strength: 'Thanks for giving it a go. Let’s try a reply about the topic.',
      improvement: engagement.latest === 'blocking'
        ? `Let’s leave room for a reply by answering the question.${paused ? ' Two replies off track have paused this practice.' : ''}`
        : `Let’s bring your answer back to the question.${paused ? ' Two replies off track have paused this practice.' : ''}`,
      suggestion: 'Try one detail that answers your partner, or ask a related question.',
      evidenceQuote: quote,
    },
  }
}

// Failed candidates are only available to the correction loop, never the client.
export async function generateValidatedTurn({ lesson, messages, generate, evaluate }) {
  let errors = [], candidate, assessment
  const userTurns = messages.filter(message => message.role === 'user').length
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      candidate = await generate({ lesson, messages, candidate, errors, assessment })
      // A verbatim quote can be shortened safely; invented/paraphrased quotes
      // must still fail. Review the shortened evidence against the full reply.
      const quote = candidate?.feedback?.evidenceQuote
      if (typeof quote === 'string' && quote.length > 120 && messages.at(-1).content.includes(quote)) {
        let excerpt = quote.slice(0, 120)
        const boundary = excerpt.lastIndexOf(' ')
        if (boundary >= 60) excerpt = excerpt.slice(0, boundary)
        candidate = { ...candidate, feedback: { ...candidate.feedback, evidenceQuote: excerpt } }
      }
      if (assessment && candidate) candidate = { ...candidate, engagement: assessment }
      // There is objectively no prior user turn on the first exchange. Derive
      // that fact from the transcript instead of asking a model to infer it.
      if (userTurns === 1 && candidate?.engagement) candidate = { ...candidate, engagement: { ...candidate.engagement, previous: 'none' } }
      errors = validateTurn(candidate, lesson, messages.at(-1).content, userTurns)
      if (!errors.length) {
        const review = await evaluate({ lesson, messages, candidate })
        const reviewed = userTurns === 1 && review?.engagement ? { ...review.engagement, previous: 'none' } : review?.engagement
        if (!validEngagement(reviewed, userTurns)) errors = ['INVALID_REVIEW_ENGAGEMENT']
        else {
          assessment = reviewed
          if (conversationOutcome(reviewed) !== 'continue') {
            const setback = reviewedSetback(lesson, messages, reviewed)
            const setbackErrors = validateTurn(setback, lesson, messages.at(-1).content, userTurns)
            if (!setbackErrors.length) return { ...setback, outcome: conversationOutcome(reviewed), assessmentVersion: ENGAGEMENT_VERSION, validation: { approved: true, attempts: attempt } }
            errors = setbackErrors
            continue
          }
          if (!Array.isArray(review.errors)) errors = ['INVALID_REVIEW_ERRORS']
          else if (review?.approved !== true || review.errors.length) errors = [...review.errors]
          if (review?.approved !== true && !errors.length) errors = ['REVIEW_REJECTED']
          // The reviewer owns classification. If it approves the actual text,
          // a label disagreement alone does not warrant another generated turn.
          if (!errors.length) candidate = { ...candidate, engagement: reviewed }
        }
      }
      if (!errors.length) return { ...candidate, outcome: conversationOutcome(candidate.engagement), assessmentVersion: ENGAGEMENT_VERSION, validation: { approved: true, attempts: attempt } }
    } catch (error) {
      if (['AI_UNAVAILABLE', 'AI_NOT_CONFIGURED'].includes(error.message)) throw error
      errors = ['INVALID_MODEL_OUTPUT']
    }
  }
  const failure = new Error('VALIDATION_FAILED')
  failure.validationCodes = errors.filter(code => typeof code === 'string' && /^[A-Z][A-Z0-9_]{0,79}$/.test(code)).slice(0, 12)
  throw failure
}
