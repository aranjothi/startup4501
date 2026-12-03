import { useEffect, useRef, useState } from 'react'
import { FiMic, FiSend, FiSquare, FiCheck, FiMessageSquare, FiThumbsUp, FiTarget, FiAward, FiChevronDown, FiChevronLeft, FiInfo, FiMessageCircle } from 'react-icons/fi'
import PanelScreen from '../components/PanelScreen'
import { conversationCompletion } from '../rewards/completion.js'
import { SESSION_REWARD } from '../practice/scenarios.js'
import { getLesson } from './catalog.js'
import { getAttempt, getDraft, saveAttempt, saveLessonOverview } from './lessonStore.js'
import { lessonTurn, lessonSummaryTurn } from './api.js'
import { useVoiceReply } from './useVoiceReply.js'
import TopicIcon from './TopicIcon'
import { useVisualFeedback } from '../visual/useVisualFeedback.js'
import VisualReplyFeedback from '../visual/VisualReplyFeedback'
import VisualFeedbackControls, { VisualTrackingPreview } from '../visual/VisualFeedbackControls'
import VisualFramingCheck from '../visual/VisualFramingCheck'
import './Lessons.css'
import './Conversation.css'
import PracticePause from './PracticePause'
import LessonSummary from './LessonSummary'
import { buildLessonSummary } from './summarizeLesson.js'
import { lessonProgress } from './engagement.js'
import { transcriptFillers } from './disfluency.js'

function ReplyFeedback({ message }) {
  const fillers = message.source === 'voice' ? transcriptFillers(message.content) : null
  return <details className="reply-feedback"><summary><FiMessageSquare aria-hidden="true" />View feedback<FiChevronDown className="feedback-chevron" aria-hidden="true" /></summary><div className="feedback-content">
    <h4 className="feedback-strength">{['warning', 'paused'].includes(message.outcome) ? <><FiInfo aria-hidden="true" />This turn</> : <><FiThumbsUp aria-hidden="true" />What worked</>}</h4><p>{message.feedback.strength}</p>
    {message.source === 'voice' && <VisualReplyFeedback summary={message.visualSummary} omission={message.visualOmission} part="strength" />}
    <h4 className="feedback-next"><FiTarget aria-hidden="true" />Try next</h4><p>{message.feedback.improvement}</p><p>{message.feedback.suggestion}</p>
    {message.source === 'voice' && <VisualReplyFeedback summary={message.visualSummary} omission={message.visualOmission} part="next" />}
    <blockquote>“{message.feedback.evidenceQuote}”</blockquote>
    {!!fillers?.total && <div className="reply-speech-notes"><h4><FiMic aria-hidden="true" />Recognized fillers · {fillers.total}</h4><p>{Object.entries(fillers.counts).map(([word, count]) => `“${word}” × ${count}`).join(' · ')}</p><p>{fillers.total >= 3 ? 'Try a short silent pause instead of repeated fillers.' : 'A little hesitation is natural. Keep practicing!'}</p></div>}
    {message.source === 'voice' && <VisualReplyFeedback summary={message.visualSummary} omission={message.visualOmission} part="note" />}
  </div></details>
}

export default function ChatLesson({ lessonId, attemptId, coins, profile, onBack, onProgress, onRestart, onHome, onCompleted, onReplySent, tutorialActive = false, fresh = false }) {
  const [attempt, setAttempt] = useState(null)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [source, setSource] = useState('typed')
  const [pending, setPending] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [done, setDone] = useState(false)
  const [rewarded, setRewarded] = useState(false)
  const [summary, setSummary] = useState(null)
  const [visualEnabled, setVisualEnabled] = useState(false)
  const [cameraRequested, setCameraRequested] = useState(false)
  const [framingMode, setFramingMode] = useState(null)
  const [stagedReply, setStagedReply] = useState(null)
  const [paused, setPaused] = useState(false)
  const [showPause, setShowPause] = useState(false)
  const [pauseError, setPauseError] = useState('')
  const [readId, setReadId] = useState(null)
  const responseBusy = useRef(false), voiceBase = useRef('')
  const stagedReplyRef = useRef(null), startAfterFraming = useRef(false)
  const request = useRef(null), end = useRef(null), mounted = useRef(false)
  const summaryRequest = useRef(null), summaryOpen = useRef(false)
  const lesson = getLesson(attempt?.lessonId ?? lessonId)
  const visual = useVisualFeedback(visualEnabled && cameraRequested && !attemptId && !done && !paused)
  const voice = useVoiceReply((value, final) => {
    if (stagedReplyRef.current) return
    const draft = [voiceBase.current, value].filter(Boolean).join(' ')
    setText(draft); setSource('voice')
    if (final) {
      const framing = visualEnabled ? visual.takeFramingResult() : null
      const measured = visualEnabled ? visual.takeSummary() : null
      if (visualEnabled && framing?.ok !== true && draft.trim()) {
        const reply = { content: draft, base: voiceBase.current, reason: framing?.reason || 'the camera could not verify your framing' }
        stagedReplyRef.current = reply; setStagedReply(reply)
        visual.recheckFraming(); setFramingMode('reply')
      } else submitContent(draft, 'voice', measured)
    }
  }, { onStatus: visual.onVoiceStatus })
  const readOnly = !!attemptId
  const { engagedReplies: accepted, totalReplies, canComplete } = lessonProgress(messages, lesson?.requiredReplies, paused)
  const failed = messages.at(-1)?.role === 'user' && !messages.at(-1).validated
  const voiceBusy = voice.status !== 'idle'
  const framingBlocking = !!framingMode && !voiceBusy && !readOnly && !done && !paused

  useEffect(() => {
    mounted.current = true
    let cancelled = false
    async function load() {
      try {
        const saved = attemptId ? await getAttempt(attemptId) : (fresh ? null : await getDraft(lessonId))
        if (cancelled) return
        if (attemptId && !saved) throw new Error('This lesson could not be found.')
        const currentLesson = getLesson(saved?.lessonId ?? lessonId)
        if (!currentLesson) throw new Error('This lesson is no longer available.')
        const current = saved ?? { id: crypto.randomUUID(), lessonId, startedAt: Date.now(), messages: [{ id: crypto.randomUUID(), role: 'assistant', content: currentLesson.opening }] }
        if (!saved) await saveAttempt(current)
        if (cancelled) return
        setAttempt(current); setMessages(current.messages); setDone(!!current.completedAt); setPaused(!!current.paused)
        const result = await chrome.runtime.sendMessage({ type: 'GET_STATE' })
        if (!cancelled) setRewarded((result.payload?.rewardedLessonAttemptIds ?? []).includes(current.id))
      } catch (err) { if (!cancelled) setError(err.message) }
      finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true; mounted.current = false; summaryOpen.current = false; request.current?.abort(); summaryRequest.current?.abort() }
  }, [lessonId, attemptId, fresh])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, [messages.length, pending])
  useEffect(() => {
    if (!pending) return
    const id = messages.at(-1)?.id
    const timer = setTimeout(() => setReadId(id), 500)
    return () => clearTimeout(timer)
  }, [pending])
  useEffect(() => {
    if (!paused || readOnly) return
    const timer = setTimeout(() => setShowPause(true), 650)
    return () => clearTimeout(timer)
  }, [paused, readOnly])
  async function getResponse(nextMessages) {
    if (!attempt || responseBusy.current || paused) return
    responseBusy.current = true
    setPending(true); setError('')
    request.current = new AbortController()
    try {
      await saveAttempt({ ...attempt, messages: nextMessages })
      const result = await lessonTurn(lesson.id, nextMessages, request.current.signal, profile?.confidence)
      if (!mounted.current) return
      const approved = nextMessages.map((message, index) => index === nextMessages.length - 1 ? { ...message, validated: true, feedback: result.feedback, engagement: result.engagement, assessmentVersion: result.assessmentVersion, outcome: result.outcome, readAt: Date.now() } : message)
      const stalled = result.outcome === 'paused'
      const next = stalled ? approved : [...approved, { id: crypto.randomUUID(), role: 'assistant', content: result.reply }]
      const saved = await saveAttempt({ ...attempt, messages: next, paused: stalled })
      if (!mounted.current) return
      setMessages(next); setAttempt(saved); setPaused(stalled)
      if (stalled) setCameraRequested(false)
      onReplySent?.()
    } catch (err) { if (mounted.current) setError(err.message) }
    finally { responseBusy.current = false; if (mounted.current) setPending(false) }
  }
  function submitContent(content, replySource, visualSummary = null, visualOmission = null) {
    if (!content.trim() || responseBusy.current || failed || done || paused || finishing || readOnly || totalReplies >= 8) return
    if (content.length > 1500) { setError('Shorten your reply to 1,500 characters before sending.'); return }
    const next = [...messages, { id: crypto.randomUUID(), role: 'user', content: content.trim(), source: replySource, ...(replySource === 'voice' && visualSummary ? { visualSummary } : {}), ...(replySource === 'voice' && visualOmission ? { visualOmission } : {}), validated: false }]
    setMessages(next); setText(''); setSource('typed'); getResponse(next)
  }
  function send(event) {
    event?.preventDefault()
    if (!voiceBusy && !framingMode && !stagedReplyRef.current) submitContent(text, source)
  }
  function enableVisuals(value) {
    if (voiceBusy || pending || finishing || stagedReplyRef.current) return
    setVisualEnabled(value); setCameraRequested(value)
    if (value) { visual.recheckFraming(); startAfterFraming.current = false; setFramingMode('setup') }
    else setFramingMode(null)
  }
  function startVoice() {
    if (framingMode || stagedReplyRef.current) return
    if (visualEnabled && (!visual.verified || !visual.framing?.ok)) {
      visual.recheckFraming(); startAfterFraming.current = true; setFramingMode('setup'); return
    }
    voiceBase.current = text.trim(); voice.start()
  }
  function closeFraming() {
    const reply = stagedReplyRef.current
    if (reply) { setText(reply.content); setSource('voice') }
    stagedReplyRef.current = null; setStagedReply(null); setFramingMode(null)
    startAfterFraming.current = false; setVisualEnabled(false); setCameraRequested(false)
  }
  function confirmFraming() {
    if (!visual.confirmFraming()) return
    setFramingMode(null)
    if (startAfterFraming.current) { startAfterFraming.current = false; voiceBase.current = text.trim(); voice.start() }
  }
  function retryFramedReply() {
    const reply = stagedReplyRef.current
    if (!reply || !visual.confirmFraming()) return
    stagedReplyRef.current = null; setStagedReply(null); setFramingMode(null)
    setText(reply.base); setSource('voice'); voiceBase.current = reply.base; voice.start()
  }
  function keepUnframedReply() {
    const reply = stagedReplyRef.current
    if (!reply) return
    if (visual.phase === 'ready') visual.confirmFraming()
    stagedReplyRef.current = null; setStagedReply(null); setFramingMode(null)
    submitContent(reply.content, 'voice', null, { reason: reply.reason })
  }
  async function retryPractice() {
    if (finishing) return
    setFinishing(true); setPauseError(''); voice.cancel()
    try {
      await saveAttempt({ ...attempt, abandonedAt: Date.now() })
      if (mounted.current) onRestart(lesson.id)
    } catch { if (mounted.current) { setPauseError('Couldn’t restart just yet. Give it another try.'); setError('Couldn’t restart just yet. Give it another try.') } }
    finally { if (mounted.current) setFinishing(false) }
  }
  async function finish() {
    if (!attempt || !canComplete || paused || pending || failed || finishing || voiceBusy || framingMode || stagedReplyRef.current) return
    setFinishing(true); setError('')
    try {
      const completed = await saveAttempt({ ...attempt, messages }, true)
      setAttempt(completed); setDone(true)
      voice.cancel(); setCameraRequested(false)
      const result = await chrome.runtime.sendMessage({ type: 'COMPLETE_LESSON', payload: { attemptId: completed.id } })
      if (result.error) throw new Error(result.error)
      if (!mounted.current) return
      setRewarded(true)
      // The saved feedback is ready now; an optional AI overview must not hold up navigation.
      const completion = conversationCompletion(result, completed.id)
      summaryOpen.current = true
      setSummary({ completion, awarded: result.awarded === true, data: { ...buildLessonSummary(completed.messages), aiOverview: null } })
      onProgress()
      const controller = new AbortController()
      summaryRequest.current = controller
      lessonSummaryTurn(lesson.id, completed.messages, controller.signal, profile?.confidence).then(async aiOverview => {
        if (controller.signal.aborted) return
        try { await saveLessonOverview(completed.id, aiOverview) } catch { /* The local recap remains available in History. */ }
        if (!mounted.current || !summaryOpen.current || summaryRequest.current !== controller) return
        setSummary(current => current?.completion === completion ? { ...current, data: { ...current.data, aiOverview } } : current)
      }).catch(() => { /* Keep the local summary if the optional overview is unavailable. */ })
    } catch (err) { setError(err.message) }
    finally { if (mounted.current) setFinishing(false) }
  }
  function editFailed() {
    const last = messages.at(-1)
    const next = messages.slice(0, -1)
    setText(last.content); setSource(last.source ?? 'typed'); setMessages(next); setError('')
    saveAttempt({ ...attempt, messages: next }).catch(err => setError(err.message))
  }
  const footer = !loading && lesson && <>
    {error && <div className="lesson-error" role="alert"><p>{error}</p></div>}
    {voice.error && <p className="lesson-error" role="alert">{voice.error}</p>}
    {!readOnly && !done && !paused && <VisualTrackingPreview enabled={visualEnabled} recording={voiceBusy} onCameraToggle={() => { visual.recheckFraming(); startAfterFraming.current = false; setFramingMode('setup') }} visual={visual} disabled={pending || voiceBusy || finishing} />}
    {paused && !readOnly ? <div className="paused-footer"><FiMessageCircle aria-hidden="true" /><span>Practice paused.</span><button className="lesson-text-button" onClick={() => setShowPause(true)}>View feedback</button></div> : done || readOnly ? <div className="lesson-finished"><span><FiCheck /> Lesson complete!{rewarded ? ' · +10 coins, +30 XP' : ''}</span>{!rewarded && !readOnly && <button className="panel-action lesson-wide" disabled={finishing} onClick={finish}>Collect reward</button>}<button className="panel-action lesson-wide" onClick={() => onRestart(lesson.id)}>Practice again</button></div> : <>
      {canComplete && <button className="panel-action lesson-wide" disabled={pending || failed || finishing || voiceBusy} onClick={finish}><FiAward aria-hidden="true" />{finishing ? 'Saving…' : 'Complete lesson · +10 coins'}</button>}
      {failed && !pending && <div className="failed-reply"><button className="panel-action" onClick={() => getResponse(messages)}>Retry reply</button><button className="lesson-text-button" onClick={editFailed}>Edit message</button></div>}
      {totalReplies < 8 && <form className="lesson-composer" onSubmit={send}>
        <label className="sr-only" htmlFor="lesson-message">Your reply</label>
        <textarea id="lesson-message" value={text} maxLength={1500} placeholder={voice.status === 'recording' ? 'Listening…' : voice.status === 'transcribing' ? 'Finishing transcript…' : 'Message…'} disabled={pending || failed || voiceBusy || finishing} onChange={event => { setText(event.target.value); setSource('typed') }} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send() } }} rows={1} />
        <div className="composer-actions">
          <button type="button" className={`composer-icon ${voice.status === 'recording' ? 'recording' : ''}`} aria-label={voice.status === 'recording' ? 'Stop voice recording' : 'Record a voice reply'} disabled={pending || failed || finishing || ['transcribing', 'requesting'].includes(voice.status)} onClick={voice.status === 'recording' ? voice.stop : startVoice}>{voice.status === 'recording' ? <FiSquare /> : <FiMic />}</button>
          {voiceBusy && <button type="button" className="lesson-text-button" onClick={voice.cancel}>Cancel</button>}
          <button type="submit" className="composer-send" aria-label="Send reply" disabled={!text.trim() || text.length > 1500 || pending || failed || voiceBusy || finishing}><FiSend /></button>
        </div>
      </form>}
      {totalReplies >= 8 && !canComplete && <button className="panel-action lesson-wide" disabled={finishing} onClick={retryPractice}>Try lesson again</button>}
      {voice.status === 'recording' && <span className="panel-description" role="status">You’re up! Pause to send automatically.</span>}
      {text.length > 1500 && <p className="lesson-error">Shorten your reply to 1,500 characters before sending.</p>}
      {voice.status === 'transcribing' && <span className="voice-status" role="status">Finishing transcript…</span>}
      {voice.status === 'recording' && <div className="voice-wave" aria-hidden="true">{Array.from({ length: 15 }, (_, i) => <i key={i} style={{ '--wave-delay': `${i * 65}ms` }} />)}</div>}
    </>}
  </>
  const chatHeader = <header className="conversation-header" inert={framingBlocking ? '' : undefined}>
    <button className="conversation-back" aria-label="Back to lessons" onClick={onBack} disabled={finishing || !!summary}><FiChevronLeft /></button>
    <div className="conversation-person"><span className="conversation-avatar" aria-hidden="true"><TopicIcon topicId={lesson?.topicId} /></span><strong>{lesson?.partnerName ?? 'Your practice partner'}</strong><span>AI practice partner</span></div>
    <span className="conversation-header-icon" aria-hidden="true"><FiMessageCircle /></span>
  </header>
  const framingOverlay = framingBlocking ? <VisualFramingCheck mode={framingMode} phase={visual.phase} framing={visual.framing} visual={visual} reason={stagedReply?.reason} onBack={closeFraming} onContinue={confirmFraming} onRetryReply={retryFramedReply} onKeepReply={keepUnframedReply} /> : null
  return <PanelScreen title={summary ? 'Summary' : readOnly ? 'Review' : 'Lesson'} coins={coins} onBack={onBack} backDisabled={finishing || !!summary} className="lesson-chat" topic={lesson?.topicId} footer={summary ? null : footer} overlay={framingOverlay} header={<>{chatHeader}{tutorialActive && <div className="conversation-tour-guide" aria-label="Tutorial guide" />}</>}>
    {summary ? <LessonSummary lesson={lesson} accepted={accepted} requiredReplies={lesson.requiredReplies} summary={summary.data} rewarded={summary.awarded} reward={SESSION_REWARD} onDone={() => { summaryOpen.current = false; summaryRequest.current?.abort(); onCompleted(summary.completion) }} /> : <>
      {loading ? <p role="status">Loading lesson…</p> : lesson && <>
        <details className="conversation-brief"><summary><FiInfo aria-hidden="true" /><span>{lesson.title}</span><FiChevronDown aria-hidden="true" /></summary>
          <div className="lesson-context"><p>{lesson.goal}</p><span>{Math.min(accepted, lesson.requiredReplies)} / {lesson.requiredReplies} engaged replies</span></div>
          {!readOnly && !done && !paused && <button className="lesson-text-button" disabled={pending || voiceBusy || finishing} onClick={retryPractice}>Restart lesson</button>}

        </details>
        {!readOnly && !done && !paused && <VisualFeedbackControls enabled={visualEnabled} disabled={pending || voiceBusy || finishing} onEnabled={enableVisuals} />}
        <div className="conversation-day">{readOnly ? 'Your conversation' : 'Today'}</div>
        <div className="chat-messages">{messages.map((message, index) => <div key={message.id} className={`chat-message ${message.role}`}>
          <span className="message-author">{message.role === 'assistant' ? lesson.partnerName : message.source === 'voice' ? 'You · Voice' : 'You'}</span>
          <p className="message-bubble">{message.content}</p>
          {message.role === 'user' && index === messages.length - (messages.at(-1)?.role === 'assistant' ? 2 : 1) && <span className="message-receipt">{message.validated || readId === message.id ? 'Read' : pending ? 'Delivered' : 'Retry needed'}</span>}
          {message.role === 'user' && message.validated && message.feedback && <ReplyFeedback message={message} />}
          {message.outcome === 'warning' && <p className="conversation-nudge">Let’s get back to the question. Feedback has a tip to help.</p>}
        </div>)}{pending && <div className="typing-indicator" role="status" aria-label="Practice partner is typing"><i /><i /><i /></div>}</div><div ref={end} />
      </>}
      {!loading && !lesson && error && <p role="alert" className="lesson-error">{error}</p>}
      {showPause && !readOnly && <PracticePause feedback={messages.at(-1)?.feedback} busy={finishing} error={pauseError} onRetry={retryPractice} onHome={() => { voice.cancel(); onHome() }} />}
    </>}
  </PanelScreen>
}
