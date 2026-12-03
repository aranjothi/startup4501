import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import PhoneViewport from './components/PhoneViewport'
import { FiCalendar, FiCheckSquare } from 'react-icons/fi'
import './App.css'
import './practice/Practice.css'
import Settings from './Settings'
import WorkScreen from './work/WorkScreen'
import RewardNotification from './rewards/RewardNotification'
import { presentCompletion } from './rewards/completion.js'
import Shop from './Shop'
import Customize from './pet/Customize'
import HomeScene from './home/HomeScene'
import { getPetImage as getMoodImage } from './pet/PetAppearance'
import { equippedCosmetics } from './pet/cosmetics.js'
import PracticeRoom from './practice/PracticeRoom'
import Onboarding from './lessons/Onboarding'
import Welcome from './lessons/Welcome'
import GuidedTour, { TOUR_STEPS } from './tutorial/GuidedTour'
import LessonFeed from './lessons/LessonFeed'
import ChatLesson from './lessons/ChatLesson'
import HistoryScreen from './lessons/HistoryScreen'
import { recommendedLesson } from './lessons/catalog.js'
import { listCompletions } from './lessons/lessonStore.js'
import TasksMenu from './tasks/TasksMenu'
import RecommendedLesson from './lessons/RecommendedLesson'
import './lessons/Lessons.css'
import coinImg from './assets/ui/coin.png'
import treatImg from './assets/ui/treat.png'
import phoneImg from './assets/ui/phone_test.png'
import { listSessions } from './practice/sessionStore.js'
import './theme/Playful.css'
import './theme/Motion.css'

function getXPMessage(xp, max) {
  const pct = (xp / max) * 100
  if (pct >= 75) return 'Almost there!'
  if (pct >= 50) return 'Look at that progress!'
  if (pct >= 25) return 'Good start!'
  return 'Let’s make a start!'
}

function getHungerMessage(hunger) {
  if (hunger >= 75) return 'Well fed!'
  if (hunger >= 50) return 'Ready for a snack'
  if (hunger >= 25) return 'Time for a treat'
  return 'Needs a good meal'
}

function getMoodMessage(mood) {
  if (mood >= 75) return 'Very happy!'
  if (mood >= 50) return 'Feeling okay'
  if (mood >= 25) return 'Could use some company'
  return 'Needs a little care'
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/>
    </svg>
  )
}

function UtensilsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/>
    </svg>
  )
}

function SmileyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z"/>
    </svg>
  )
}

function StatRow({ iconEl, iconClass, label, subtitle, value, max, barClass }) {
  return (
    <div className="stat-row" title={subtitle} aria-label={`${label}: ${value} of ${max}. ${subtitle}`}>
      <div className={`stat-icon-circle ${iconClass}`}>{iconEl}</div>
      <div className="stat-body">
        <div className="stat-top">
          <div className="stat-text">
            <span className="stat-name">{label}</span>
            <span className="stat-subtitle">{subtitle}</span>
          </div>
          <span className="stat-value">{value} / {max}</span>
        </div>
        <div className="bar-track">
          <div className={`bar-fill ${barClass}`} style={{ width: `${(value / max) * 100}%` }} />
        </div>
      </div>
    </div>
  )
}

function formatNum(n) {
  if (n >= 1_000_000) return `${Math.floor(n / 1_000_000)}M+`
  if (n >= 1_000) return `${Math.floor(n / 1_000)}K+`
  return String(n)
}

function levelFontSize(level) {
  const len = `Lvl ${formatNum(level)}`.length
  if (len >= 9) return '7px'
  if (len >= 8) return '7.5px'
  return '9px'
}

export default function App() {
  const [userState, setUserState] = useState(null)
  const [sessions, setSessions] = useState([])
  const [screen, setScreen] = useState('home')
  const [practiceTarget, setPracticeTarget] = useState({})
  const [completions, setCompletions] = useState([])
  const [lessonTarget, setLessonTarget] = useState({})
  const [lessonKey, setLessonKey] = useState(0)
  const [settingsReturn, setSettingsReturn] = useState('home')
  const [surveyReturn, setSurveyReturn] = useState('settings')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [rewardNotification, setRewardNotification] = useState(null)
  const [showTutorial, setShowTutorial] = useState(false)
  const [tutorialStep, setTutorialStep] = useState(0)
  const completedNotices = useRef(new Set())
  const dismissRewardNotification = useCallback(() => setRewardNotification(null), [])
  const advanceTutorial = useCallback(() => setTutorialStep(step => step + 1), [])
  function completed(completion) {
    presentCompletion(completion, { setUserState, setScreen, setNotification: setRewardNotification }, completedNotices.current)
  }
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [cursor, setCursor] = useState({ x: 0, y: 0 })
  const petRef = useRef(null)

  async function refresh() {
    try {
      const [response, history, completed] = await Promise.all([
        chrome.runtime.sendMessage({ type: 'GET_STATE' }), listSessions(), listCompletions(),
      ])
      if (response.error) throw new Error(response.error)
      setUserState(response.payload)
      setSessions(history)
      setCompletions(completed)
      if (!response.payload.learningProfile) setScreen(current => ['welcome', 'onboarding'].includes(current) ? current : 'welcome')
      setError('')
    } catch (err) { setError(`Could not load YipYip. ${err.message}`) }
  }
  useEffect(() => {
    refresh()
    function onChange(changes) {
      if (changes.userState?.newValue) {
        setUserState(changes.userState.newValue)
        listSessions().then(setSessions).catch(err => setError(err.message))
        listCompletions().then(setCompletions).catch(err => setError(err.message))
      }
    }
    chrome.storage.onChanged.addListener(onChange)
    window.addEventListener('focus', refresh)
    return () => {
      chrome.storage.onChanged.removeListener(onChange)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  async function feed() {
    if (busy) return
    setBusy(true)
    try {
      const result = await chrome.runtime.sendMessage({ type: 'USE_TREAT' })
      if (result.error) setNotice(result.error)
      else { setUserState(result.payload); setNotice(`${result.payload.pet.name} enjoyed that treat!`) }
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  useEffect(() => {
    if (!dragging) return
    const move = event => setCursor({ x: event.clientX, y: event.clientY })
    const up = event => {
      setDragging(false)
      const box = petRef.current?.getBoundingClientRect()
      if (box && event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom) feed()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [dragging])
  function openPractice() { setScreen('practice') }
  function openWork() { setScreen('work') }
  function openRecording(sessionId) { setPracticeTarget({ sessionId }); setScreen('recording') }
  function closeRecording() { setScreen('history'); refresh() }
  function openLesson(lessonId, attemptId, fresh = false) {
    setLessonTarget({ lessonId, attemptId, fresh }); setLessonKey(key => key + 1); setScreen('lesson')
  }
  function openSettings(from = 'home') { setSettingsReturn(from); setScreen('settings') }
  function openSurvey(from) { setSurveyReturn(from); setScreen('survey') }
  async function startTutorial() {
    setScreen('home'); setTutorialStep(0); setShowTutorial(true)
    try {
      const result = await chrome.runtime.sendMessage({ type: 'START_TUTORIAL' })
      if (!result.error) setUserState(result.payload)
    } catch { /* best-effort: the Shop step may just show as unaffordable this session */ }
  }
  async function finishTutorial() {
    setShowTutorial(false)
    try {
      const result = await chrome.runtime.sendMessage({ type: 'COMPLETE_TUTORIAL' })
      if (!result.error) setUserState(result.payload)
    } catch { /* best-effort: the tutorial still won't reappear this session */ }
  }


  if (!userState) return <div className="loading" role="status">{error || 'Waking up Pal…'}{error && <button onClick={refresh}>Try again</button>}</div>
  const { pet, coins, treats = 0 } = userState
  const nextLesson = recommendedLesson(userState.learningProfile, completions)
  return <PhoneViewport><div className="phone-container">
    <img src={phoneImg} className="phone-frame-img" alt="" aria-hidden="true" />
    <div className="phone-screen">
      {rewardNotification && <RewardNotification key={rewardNotification.id} reward={rewardNotification} onDone={dismissRewardNotification} />}
      <main className="app" style={{ visibility: screen === 'home' ? 'visible' : 'hidden' }} aria-hidden={screen !== 'home'}>
          <header className="header">
            <div className="pet-pill">
              <div className={`pet-pill-avatar ${pet.mood <= 17 ? 'upset' : ''}`}>
                <img src={getMoodImage(pet.mood)} alt={pet.name} />
              </div>
              <div className="pet-pill-info">
                <span className="pet-pill-name">{pet.name}</span>
                <span className="pet-pill-level" style={{ fontSize: levelFontSize(pet.level) }}>Lvl {formatNum(pet.level)}</span>
              </div>
            </div>
            <nav className="nav-right" aria-label="Main navigation">
                <button className="nav-btn" title="Shop" onClick={() => setScreen('shop')}>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                    <path fillRule="evenodd" d="M7.5 6v.75H5.513c-.96 0-1.764.724-1.865 1.679l-1.263 12A1.875 1.875 0 0 0 4.25 22.5h15.5a1.875 1.875 0 0 0 1.865-2.071l-1.263-12a1.875 1.875 0 0 0-1.865-1.679H16.5V6a4.5 4.5 0 1 0-9 0ZM12 3a3 3 0 0 0-3 3v.75h6V6a3 3 0 0 0-3-3Zm-3 8.25a3 3 0 1 0 6 0v-.75a.75.75 0 0 1 1.5 0v.75a4.5 4.5 0 1 1-9 0v-.75a.75.75 0 0 1 1.5 0v.75Z" clipRule="evenodd" />
                  </svg>
                  <span className="nav-label">Shop</span>
                </button>
                <button className="nav-btn" title="Tasks" onClick={() => setScreen('tasks')}>
                  <FiCheckSquare aria-hidden="true" />
                  <span className="nav-label">Tasks</span>
                </button>
                <button className="nav-btn" title="History" onClick={() => setScreen('history')}>
                  <FiCalendar />
                  <span className="nav-label">History</span>
                </button>
                <button className="nav-btn" title="Settings" onClick={() => openSettings()}>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                    <path fillRule="evenodd" d="M12 6.75a5.25 5.25 0 0 1 6.775-5.025.75.75 0 0 1 .313 1.248l-3.32 3.319c.063.475.276.934.641 1.299.365.365.824.578 1.3.64l3.318-3.319a.75.75 0 0 1 1.248.313 5.25 5.25 0 0 1-5.472 6.756c-1.018-.086-1.87.1-2.309.634L7.344 21.3A3.298 3.298 0 1 1 2.7 16.657l8.684-7.151c.533-.44.72-1.291.634-2.309A5.342 5.342 0 0 1 12 6.75ZM4.117 19.125a.75.75 0 0 1 .75-.75h.008a.75.75 0 0 1 .75.75v.008a.75.75 0 0 1-.75.75h-.008a.75.75 0 0 1-.75-.75v-.008Z" clipRule="evenodd" />
                    <path d="m10.076 8.64-2.201-2.2V4.874a.75.75 0 0 0-.364-.643l-3.75-2.25a.75.75 0 0 0-.916.113l-.75.75a.75.75 0 0 0-.113.916l2.25 3.75a.75.75 0 0 0 .643.364h1.564l2.062 2.062 1.575-1.297Z" />
                    <path fillRule="evenodd" d="m12.556 17.329 4.183 4.182a3.375 3.375 0 0 0 4.773-4.773l-3.306-3.305a6.803 6.803 0 0 1-1.53.043c-.394-.034-.682-.006-.867.042a.589.589 0 0 0-.167.063l-3.086 3.748Zm3.414-1.36a.75.75 0 0 1 1.06 0l1.875 1.876a.75.75 0 1 1-1.06 1.06L15.97 17.03a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
                  </svg>
                  <span className="nav-label">Settings</span>
                </button>
              <span className="coins"><img className="coin-icon" src={coinImg} alt="coins" />{formatNum(coins)}</span>
            </nav>
          </header>
          <div className="pet-card"><div className="stats-inner">
            <StatRow iconEl={<StarIcon />} iconClass="icon-xp" label="XP" subtitle={getXPMessage(pet.xp, pet.level * 100)} value={pet.xp} max={pet.level * 100} barClass="xp" />
            <StatRow iconEl={<UtensilsIcon />} iconClass="icon-hunger" label="Hunger" subtitle={getHungerMessage(pet.hunger)} value={Math.ceil(pet.hunger)} max={100} barClass="hunger" />
            <StatRow iconEl={<SmileyIcon />} iconClass="icon-mood" label="Mood" subtitle={getMoodMessage(pet.mood)} value={Math.ceil(pet.mood)} max={100} barClass="mood" />
          </div></div>
          <section className="recommended-slot" aria-label="Recommended actions">
            <RecommendedLesson key={nextLesson.id} lesson={nextLesson} onOpen={openLesson} />
          </section>
          <div className="home-notices">
            {notice && <p className="feed-notif feed-notif-in" role="status">{notice}</p>}
            {error && <p className="feed-notif feed-notif-in" role="alert">{error}</p>}
          </div>
          <HomeScene pet={pet} cosmetics={equippedCosmetics(userState)} targetRef={petRef} treats={treats} busy={busy}
            onFeed={feed} onDressUp={() => setScreen('customize')} onTreatPointerDown={event => {
              if (treats && !busy && event.button === 0) { event.preventDefault(); setDragging(true); setCursor({ x: event.clientX, y: event.clientY }) }
            }} />
      </main>
      {screen === 'tasks' && <TasksMenu coins={coins} activeWork={userState.work?.active} onBack={() => setScreen('home')} onConversations={openPractice} onWork={openWork} />}
      {screen === 'work' && <WorkScreen userState={userState} onUpdate={setUserState} onCompleted={completed} onBack={() => setScreen('tasks')} />}
      {screen === 'welcome' && <Welcome onStart={() => setScreen('onboarding')} />}
      {['onboarding', 'survey'].includes(screen) && <Onboarding profile={userState.learningProfile} coins={coins} onBack={() => setScreen(screen === 'survey' ? surveyReturn : 'welcome')} onDone={state => { setUserState(state); if (screen === 'onboarding') startTutorial(); else setScreen('practice') }} />}
      {showTutorial && <GuidedTour step={tutorialStep} screen={screen} onAdvance={advanceTutorial} onSkip={finishTutorial} />}
      {screen === 'practice' && <LessonFeed profile={userState.learningProfile} completions={completions} coins={coins} onBack={() => setScreen('tasks')} onLesson={openLesson} onPreferences={() => openSurvey('practice')} />}
      {screen === 'lesson' && <ChatLesson tutorialActive={showTutorial} onCompleted={completed} key={lessonKey} {...lessonTarget} profile={userState.learningProfile} coins={coins} onBack={() => { setScreen(lessonTarget.attemptId ? 'history' : 'practice'); refresh() }} onHome={() => { setScreen('home'); refresh() }} onProgress={refresh} onRestart={id => openLesson(id, undefined, true)} onReplySent={showTutorial && TOUR_STEPS[tutorialStep]?.id === 'send-reply' ? advanceTutorial : undefined} />}
      {screen === 'recording' && <PracticeRoom onCompleted={completed} coins={coins} initialSessionId={practiceTarget.sessionId} onClose={closeRecording} />}
      {screen === 'history' && <HistoryScreen coins={coins} work={userState.work} completions={completions} legacySessions={sessions} onDeleted={refresh} onBack={() => setScreen('home')} onAttempt={id => openLesson(null, id)} onRecording={openRecording} />}
      {screen === 'settings' && <Settings userState={userState} onClose={() => setScreen(settingsReturn)} onPreferences={() => openSurvey('settings')} onApply={state => { setUserState(state); setScreen(settingsReturn) }} />}
      {screen === 'customize' && <Customize userState={userState} onClose={() => setScreen('home')} onUpdate={setUserState} />}
      {screen === 'shop' && <Shop userState={userState} onClose={() => setScreen('home')} onUpdate={setUserState} />}
    </div>
    {dragging && createPortal(<img className="dragged-treat" src={treatImg} alt="" style={{ left: cursor.x - 15, top: cursor.y - 15 }} />, document.body)}
  </div></PhoneViewport>
}
