import { useEffect, useId, useRef, useState } from 'react'
import { FiChevronLeft, FiChevronRight, FiZap, FiCalendar, FiAward, FiVideo, FiTrash2, FiFileText } from 'react-icons/fi'
import PanelScreen from '../components/PanelScreen'
import { getLesson, getTopic } from './catalog.js'
import { localDayKey, monthDays, practiceStats } from './calendar.js'
import { getScenario, formatTime } from '../practice/scenarios.js'
import TopicIcon from './TopicIcon'
import './Lessons.css'
import { deleteAttempt, getAttempt } from './lessonStore.js'
import LessonSummary from './LessonSummary'
import { buildLessonSummary } from './summarizeLesson.js'
import { lessonProgress } from './engagement.js'
import DeleteConversationDialog from './DeleteConversationDialog'
import WorkHistory from '../work/WorkHistory'

export default function HistoryScreen({ coins, completions = [], legacySessions = [], work, initialSection = 'conversations', onBack, onAttempt, onRecording, onDeleted }) {
  const [section, setSection] = useState(initialSection === 'work' ? 'work' : 'conversations')
  const historyId = useId()
  const tabRefs = useRef({})
  function navigateTabs(event) {
    let next
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') next = section === 'conversations' ? 'work' : 'conversations'
    else if (event.key === 'Home') next = 'conversations'
    else if (event.key === 'End') next = 'work'
    else return
    event.preventDefault()
    setSection(next)
    tabRefs.current[next]?.focus()
  }
  const today = new Date()
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [selected, setSelected] = useState(() => localDayKey(today))
  const [pendingDelete, setPendingDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [deletedIds, setDeletedIds] = useState([])
  const [summaryId, setSummaryId] = useState(null)
  const [recap, setRecap] = useState(null)
  const [summaryError, setSummaryError] = useState('')
  const [summaryRetry, setSummaryRetry] = useState(0)
  useEffect(() => {
    if (!summaryId) return
    let cancelled = false
    setRecap(null); setSummaryError('')
    getAttempt(summaryId).then(attempt => {
      if (cancelled) return
      if (!attempt?.completedAt) throw new Error('This saved session could not be found.')
      const lesson = getLesson(attempt.lessonId) ?? { title: 'Conversation lesson', requiredReplies: 3 }
      setRecap({ id: summaryId, lesson, accepted: lessonProgress(attempt.messages, lesson.requiredReplies).engagedReplies,
        data: { ...buildLessonSummary(attempt.messages), aiOverview: attempt.summaryOverview ?? null } })
    }).catch(error => { if (!cancelled) setSummaryError(error.message || 'Could not open this summary. Try again.') })
    return () => { cancelled = true }
  }, [summaryId, summaryRetry])
  const visibleCompletions = completions.filter(item => !deletedIds.includes(item.id))
  const stats = practiceStats(visibleCompletions, today)
  const counts = new Map()
  for (const item of visibleCompletions) counts.set(item.dayKey, (counts.get(item.dayKey) ?? 0) + 1)
  const selectedLessons = visibleCompletions.filter(item => item.dayKey === selected)
  const canNext = month.getFullYear() < today.getFullYear() || (month.getFullYear() === today.getFullYear() && month.getMonth() < today.getMonth())
  const selectedDate = new Date(`${selected}T12:00:00`)
  function changeMonth(offset) { setMonth(value => new Date(value.getFullYear(), value.getMonth() + offset, 1)) }
  function cancelDelete() { if (!deleting) { setPendingDelete(null); setDeleteError('') } }
  async function confirmDelete() {
    if (!pendingDelete || deleting) return
    setDeleting(true); setDeleteError('')
    try {
      await deleteAttempt(pendingDelete.id)
      setDeletedIds(ids => [...ids, pendingDelete.id])
      setPendingDelete(null)
      await onDeleted?.()
    } catch (error) { setDeleteError(error.message || 'Could not delete this conversation. Please try again.') }
    finally { setDeleting(false) }
  }
  const deleteTitle = getLesson(pendingDelete?.lessonId)?.title ?? 'Conversation lesson'
  if (summaryId) return <PanelScreen key={`summary-${summaryId}`} title="Summary" className="history-summary" coins={coins} onBack={() => setSummaryId(null)}>
    {summaryError ? <><p role="alert">{summaryError}</p><button className="panel-action" onClick={() => setSummaryRetry(value => value + 1)}>Try again</button></> : recap?.id === summaryId
      ? <LessonSummary lesson={recap.lesson} accepted={recap.accepted} requiredReplies={recap.lesson.requiredReplies} summary={recap.data} review onDone={() => setSummaryId(null)} />
      : <p role="status">Opening your summary…</p>}
  </PanelScreen>
  return <PanelScreen key="history" title="History" className="history-screen" coins={coins} onBack={onBack} backDisabled={deleting} overlay={pendingDelete && <DeleteConversationDialog title={deleteTitle} busy={deleting} error={deleteError} onCancel={cancelDelete} onConfirm={confirmDelete} />}>
    <div className="history-tabs" role="tablist" aria-label="History categories">
      {['conversations', 'work'].map(value => <button key={value} type="button" role="tab" aria-selected={section === value}
        id={`${historyId}-${value}-tab`} aria-controls={`${historyId}-${value}-panel`} tabIndex={section === value ? 0 : -1}
        ref={element => { tabRefs.current[value] = element }} disabled={deleting} onKeyDown={navigateTabs} onClick={() => setSection(value)}>{value === 'conversations' ? 'Conversations' : 'Work'}</button>)}
    </div>
    {section === 'work' ? <div className="history-tabpanel work-screen work-history" role="tabpanel" id={`${historyId}-work-panel`} aria-labelledby={`${historyId}-work-tab`} tabIndex={0}>
      <WorkHistory work={work} />
    </div> : <div className="history-tabpanel" role="tabpanel" id={`${historyId}-conversations-panel`} aria-labelledby={`${historyId}-conversations-tab`} tabIndex={0}>
    <div className="history-stats">
      <div className="panel-card streak-stat"><span className="history-stat-icon"><FiZap aria-hidden="true" /></span><strong>{stats.current}</strong><span>day streak</span></div>
      <div className="panel-card small-stat practiced-stat"><FiCalendar className="history-corner-icon" aria-hidden="true" /><strong>{stats.daysPracticed}</strong><span>Days practiced</span></div>
      <div className="panel-card small-stat longest-stat"><FiAward className="history-corner-icon" aria-hidden="true" /><strong>{stats.longest}</strong><span>Longest streak</span></div>
    </div>
    <section className="panel-card calendar-card" aria-label="Practice calendar">
      <header className="calendar-header"><button aria-label="Previous month" onClick={() => changeMonth(-1)}><FiChevronLeft /></button><h3 aria-live="polite">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3><button aria-label="Next month" disabled={!canNext} onClick={() => changeMonth(1)}><FiChevronRight /></button></header>
      <div className="calendar-grid"><div className="calendar-weekdays">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => <span key={index} aria-hidden="true">{day}</span>)}</div>
        {monthDays(month.getFullYear(), month.getMonth()).map((day, index) => day ? <button key={day.key} className={`calendar-day ${counts.has(day.key) ? 'practiced' : ''} ${day.key === localDayKey(today) ? 'today' : ''}`} aria-pressed={selected === day.key} aria-label={`${new Date(`${day.key}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'long' })}: ${counts.get(day.key) ?? 0} ${counts.get(day.key) === 1 ? 'lesson' : 'lessons'} completed`} onClick={() => setSelected(day.key)}><span>{day.day}</span>{counts.has(day.key) && <i aria-hidden="true" />}</button> : <span key={`blank-${index}`} />)}
      </div>
    </section>
    <section className="panel-card daily-lessons"><h3 className="icon-heading" tabIndex={-1}><FiCalendar aria-hidden="true" />{selectedDate.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}</h3>
      {!selectedLessons.length ? <p className="panel-description">No lessons on this day. More practice is ahead!</p> : selectedLessons.map(attempt => {
        const lesson = getLesson(attempt.lessonId)
        const title = lesson?.title ?? 'Conversation lesson'
        const time = new Date(attempt.completedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
        return <article className="lesson-row completed-lesson-row" data-topic={lesson?.topicId} key={attempt.id} aria-label={`${title} at ${time}`}>
          <div className="history-row-actions">
            <button className="topic-icon-badge history-open-icon" aria-label={`Open ${title} at ${time}`} onClick={() => onAttempt(attempt.id)}><TopicIcon topicId={lesson?.topicId} /></button>
            <button className="history-trash" aria-label={`Delete ${title} at ${time}`} onClick={() => { setDeleteError(''); setPendingDelete(attempt) }}><FiTrash2 aria-hidden="true" /></button>
          </div>
          <div className="history-conversation-content">
            <button className="history-conversation-link" onClick={() => onAttempt(attempt.id)}><span><strong>{title}</strong><small>{getTopic(lesson?.topicId)?.title} · {time}</small></span><FiChevronRight aria-hidden="true" /></button>
            <button className="history-summary-link" aria-label={`View summary feedback for ${title} at ${time}`} onClick={() => setSummaryId(attempt.id)}><FiFileText aria-hidden="true" />Summary feedback</button>
          </div>
        </article>
      })}
    </section>
    {legacySessions?.length > 0 && <details className="panel-card legacy-history"><summary className="icon-heading"><FiVideo aria-hidden="true" />Earlier recordings</summary>{legacySessions.map(session => <button className="lesson-row" key={session.id} onClick={() => onRecording(session.id)}><span><strong>{getScenario(session.scenarioId).title}</strong><small>{new Date(session.createdAt).toLocaleDateString()} · {formatTime(session.duration)}</small></span><FiChevronRight /></button>)}</details>}
    </div>}
  </PanelScreen>
}
