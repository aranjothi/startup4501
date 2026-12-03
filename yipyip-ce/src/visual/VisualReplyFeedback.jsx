import { buildDeliveryFeedback } from './coaching.js'
import './VisualCoaching.css'

export default function VisualReplyFeedback({ summary, omission, part = 'all' }) {
  const feedback = buildDeliveryFeedback(summary, omission)
  return <>
    {['all', 'strength'].includes(part) && feedback.strength.map(text => <p key={text}>{text}</p>)}
    {['all', 'next'].includes(part) && feedback.next.map(text => <p key={text}>{text}</p>)}
    {['all', 'note'].includes(part) && feedback.note && <p className="feedback-capture-note">{feedback.note}</p>}
  </>
}
