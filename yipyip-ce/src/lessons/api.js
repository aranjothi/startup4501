import { serverUrl } from './serverUrl.js'
import { validEngagement, conversationOutcome, ENGAGEMENT_VERSION } from './engagement.js'

const BASE = serverUrl(import.meta.env?.VITE_AI_SERVER_URL)
async function request(path, { body, contentType, signal }) {
  let response
  try {
    response = await fetch(`${BASE}${path}`, { method: 'POST', headers: { 'Content-Type': contentType }, body, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(150000)]) : AbortSignal.timeout(150000) })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new Error('Practice is temporarily unavailable. Let’s try again shortly.')
  }
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Couldn’t get a reply just yet. Try again.')
  return result
}
export async function lessonTurn(lessonId, messages, signal, confidence) {
  const result = await request('/api/turn', { body: JSON.stringify({ lessonId, confidence, messages: messages.map(({ role, content, source }) => ({ role, content, ...(role === 'user' ? { source: source === 'voice' ? 'voice' : 'typed' } : {}) })) }), contentType: 'application/json', signal })
  if (result.validation?.approved !== true || typeof result.reply !== 'string' || !result.feedback) throw new Error('Couldn’t check that reply. Let’s try again.')
  if (result.assessmentVersion !== ENGAGEMENT_VERSION || !validEngagement(result.engagement, messages.filter(message => message.role === 'user').length) || result.outcome !== conversationOutcome(result.engagement)) throw new Error('Couldn’t check that feedback. Let’s try again.')
  return result
}
export async function lessonSummaryTurn(lessonId, messages, signal, confidence) {
  const result = await request('/api/lesson-summary', { body: JSON.stringify({ lessonId, confidence, messages: messages.map(({ role, content, source }) => ({ role, content, ...(role === 'user' ? { source: source === 'voice' ? 'voice' : 'typed' } : {}) })) }), contentType: 'application/json', signal })
  if (result.validation?.approved !== true || typeof result.overview !== 'string' || typeof result.strength !== 'string' || typeof result.improvement !== 'string') throw new Error('The lesson summary could not be validated. Please retry.')
  return { overview: result.overview, strength: result.strength, improvement: result.improvement }
}
export async function transcribeReply(blob, signal) {
  const result = await request('/api/transcribe', { body: blob, contentType: blob.type || 'audio/webm', signal })
  if (typeof result.text !== 'string' || !result.text.trim()) throw new Error('Didn’t catch that. Give your voice reply another try.')
  return result.text
}
