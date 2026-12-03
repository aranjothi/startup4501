import { FiAward, FiThumbsUp, FiTarget, FiMessageSquare, FiMessageCircle, FiHome, FiChevronLeft } from 'react-icons/fi'

export default function LessonSummary({ lesson, accepted, requiredReplies, summary, rewarded, reward, onDone, review = false }) {
  const feedback = summary.aiOverview || summary.lastFeedback
  return <div className="lesson-summary">
    <span className="lesson-summary-icon" aria-hidden="true"><FiAward /></span>
    <h2>{review ? 'Your practice recap' : 'Nice practice!'}</h2>
    <p className="lesson-summary-title">{lesson.title}</p>
    <ul className="lesson-summary-stats">
      <li>{Math.min(accepted, requiredReplies)} / {requiredReplies} engaged replies</li>
      {rewarded && <li>+{reward.coins} coins · +{reward.xp} XP · +{reward.mood} mood</li>}
    </ul>
    {(feedback || summary.deliveryFeedback) && <div className="lesson-summary-feedback">
      {summary.aiOverview && <><h4><FiMessageCircle aria-hidden="true" />Overall</h4><p>{summary.aiOverview.overview}</p></>}
      <h4><FiThumbsUp aria-hidden="true" />What worked</h4>{feedback?.strength && <p>{feedback.strength}</p>}
      {summary.deliveryFeedback?.strength.map(text => <p key={text}>{text}</p>)}
      <h4><FiTarget aria-hidden="true" />Try next</h4>{feedback?.improvement && <p>{feedback.improvement}</p>}
      {summary.deliveryFeedback?.next.map(text => <p key={text}>{text}</p>)}
    </div>}
    {!!summary.fillers.total && <p className="lesson-summary-note"><FiMessageSquare aria-hidden="true" />Recognized fillers · {summary.fillers.total}</p>}
    <button type="button" className="panel-action lesson-wide" onClick={onDone}>{review ? <FiChevronLeft aria-hidden="true" /> : <FiHome aria-hidden="true" />}{review ? 'Back to history' : 'Go home'}</button>
  </div>
}
