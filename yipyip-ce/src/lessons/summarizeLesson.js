import { transcriptFillers } from './disfluency.js'
import { buildDeliveryFeedback } from '../visual/coaching.js'

// Aggregates one completed attempt's validated replies into an overall
// end-of-lesson readout. Pure and synchronous: everything it needs already
// lives on the saved messages, so it can run entirely on the client.
export function buildLessonSummary(messages = []) {
  const replies = messages.filter(message => message.role === 'user' && message.validated)
  const fillers = replies.filter(reply => reply.source === 'voice').reduce((totals, reply) => {
    const found = transcriptFillers(reply.content)
    totals.total += found.total
    for (const [word, count] of Object.entries(found.counts)) totals.counts[word] = (totals.counts[word] ?? 0) + count
    return totals
  }, { total: 0, counts: {} })
  const lastVisual = replies.findLast(reply => reply.source === 'voice' && !reply.visualOmission?.reason && reply.visualSummary?.version === 1 && reply.visualSummary.status === 'measured')
  const deliveryFeedback = lastVisual ? buildDeliveryFeedback(lastVisual.visualSummary) : null
  return { totalReplies: replies.length, fillers, deliveryFeedback, lastFeedback: replies.at(-1)?.feedback ?? null }
}
