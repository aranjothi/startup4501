import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FiStar } from 'react-icons/fi'
import happyDog from '../assets/pet/happy.png'
import './GuidedTour.css'

// Each step either shows a plain card ('info'), highlights a real element and
// waits for a real click on it ('click'), or highlights a real element and
// waits for an outside signal to advance ('external' — used only for sending
// a lesson reply, which can't be detected as a single click on one button).
export const TOUR_STEPS = [
  { id: 'welcome', kind: 'info', title: 'Hi, I’m your pal!', body: 'I’ll show you around. Let’s try a conversation first.' },
  { id: 'open-tasks', kind: 'click', screen: 'home', selector: '.nav-btn[title="Tasks"]', title: 'Let’s explore!', body: 'Tap Tasks to see what we can do.' },
  { id: 'open-converse', kind: 'click', screen: 'tasks', selector: '.tasks-menu-conversations', title: 'Let’s chat!', body: 'Tap Converse for a little practice.' },
  { id: 'pick-lesson', kind: 'click', screen: 'practice', selector: '.lesson-row', title: 'Your pick!', body: 'Choose a lesson you’d like to try.' },
  { id: 'send-reply', kind: 'external', screen: 'lesson', selector: '.lesson-composer', title: 'You’re up!', body: 'Read the message, then send your reply.' },
  { id: 'leave-lesson', kind: 'click', screen: 'lesson', selector: '.conversation-back', title: 'Nice start!', body: 'Read the reply. Tap Back when you’re ready.' },
  { id: 'leave-converse', kind: 'click', screen: 'practice', selector: '.panel-back-btn', title: 'Come along!', body: 'Tap Back to return to Tasks.' },
  { id: 'leave-tasks', kind: 'click', screen: 'tasks', selector: '.panel-back-btn', title: 'Let’s head home', body: 'Tap Back. I’ve got a treat idea!' },
  { id: 'open-shop', kind: 'click', screen: 'home', selector: '.nav-btn[title="Shop"]', title: 'Treat time!', body: 'Here are 10 starter coins. Let’s visit Shop.' },
  { id: 'buy-treat', kind: 'click', screen: 'shop', selector: '.shop-buy-btn', title: 'A snack for me?', body: 'Tap the coin button to buy a treat.' },
  { id: 'leave-shop', kind: 'click', screen: 'shop', selector: '.panel-back-btn', title: 'Got the goodies!', body: 'Tap Back. Let’s take that treat home.' },
  { id: 'feed-pet', kind: 'click', screen: 'home', selector: '.treat-group', title: 'Snack time!', body: 'Tap my bowl to feed me.' },
  { id: 'done', kind: 'info', title: 'You’re ready!', body: 'I’ll be here! Find conversations and work sessions in Tasks.' },
]

function DogGuide({ step, index, total, onSkip, children }) {
  return <div className="tour-guide">
    <div className="tour-mascot"><span className="tour-mascot-star" aria-hidden="true"><FiStar /></span><img className="tour-dog" src={happyDog} alt="Your YipYip pal" /></div>
    <div className="tour-speech">
      <span className="tour-eyebrow"><span aria-label={`Step ${index + 1} of ${total}`}>{index + 1} of {total}</span></span>
      <h2 className="tour-callout-title">{step.title}</h2>
      <p className="tour-callout-body">{step.body}</p>
      {children}
      {onSkip && <button type="button" className="tour-skip" onClick={onSkip}>Skip tutorial</button>}
    </div>
  </div>
}

function Spotlight({ step, screen, onAdvance, onSkip, index, total }) {
  const [rect, setRect] = useState(null)
  const callout = useRef(null)
  useEffect(() => {
    setRect(null)
    if (step.screen !== screen) return
    let frame, attached = null
    function measure() {
      const target = document.querySelector(step.selector)
      if (target) {
        const box = target.getBoundingClientRect()
        const host = target.closest('.phone-screen')
        const bounds = host?.getBoundingClientRect() ?? { top: 0, left: 0 }
        const scaleX = host?.offsetWidth && bounds.width ? bounds.width / host.offsetWidth : 1
        const scaleY = host?.offsetHeight && bounds.height ? bounds.height / host.offsetHeight : 1
        const next = { top: (box.top - bounds.top) / scaleY, left: (box.left - bounds.left) / scaleX, width: box.width / scaleX, height: box.height / scaleY,
          hostWidth: host?.offsetWidth || bounds.width || 330, hostHeight: host?.offsetHeight || bounds.height || 650, guideHeight: callout.current?.offsetHeight || 150,
          slot: step.screen === 'lesson' ? host?.querySelector('.conversation-tour-guide') : null }
        setRect(previous => previous && Object.keys(next).every(key => previous[key] === next[key]) ? previous : next)
        if (step.kind === 'click' && attached !== target) { attached?.removeEventListener('click', onAdvance); target.addEventListener('click', onAdvance); attached = target }
      }
      frame = requestAnimationFrame(measure)
    }
    measure()
    return () => { cancelAnimationFrame(frame); attached?.removeEventListener('click', onAdvance) }
  }, [step, screen, onAdvance])
  if (step.screen !== screen || !rect) return null
  const guideWidth = Math.min(286, rect.hostWidth - 24)
  const below = rect.top + rect.height + 14
  const above = rect.top - rect.guideHeight - 14
  const top = Math.max(36, Math.min(below + rect.guideHeight <= rect.hostHeight - 18 ? below : above, rect.hostHeight - rect.guideHeight - 18))
  const left = Math.max(12, Math.min(rect.left, rect.hostWidth - guideWidth - 12))
  const guide = <DogGuide step={step} index={index} total={total} onSkip={onSkip} />
  const lesson = step.screen === 'lesson'
  return <div className={`tour-spotlight-layer${lesson ? ' tour-lesson-layer' : ''}`}>
    {lesson ? <div className="tour-lesson-tint" /> : <>
      <div className="tour-dim" style={{ top: 0, left: 0, width: '100%', height: Math.max(0, rect.top) }} />
      <div className="tour-dim" style={{ top: rect.top + rect.height, left: 0, width: '100%', bottom: 0 }} />
      <div className="tour-dim" style={{ top: rect.top, left: 0, width: Math.max(0, rect.left), height: rect.height }} />
      <div className="tour-dim" style={{ top: rect.top, left: rect.left + rect.width, right: 0, height: rect.height }} />
    </>}
    <div className="tour-ring" aria-hidden="true" style={{ top: rect.top - 4, left: rect.left - 4, width: rect.width + 8, height: rect.height + 8 }} />
    {rect.slot ? createPortal(guide, rect.slot) : <aside ref={callout} className="tour-callout" style={{ top, left, width: guideWidth }} aria-label="Tutorial guide">{guide}</aside>}
  </div>
}

export default function GuidedTour({ step, screen, onAdvance, onSkip, steps = TOUR_STEPS }) {
  const current = steps[step]
  if (!current) return null
  const last = step === steps.length - 1
  if (current.kind === 'info') {
    return <div className="tour-backdrop">
      <section className="tour-card" role="dialog" aria-modal="true" aria-label={current.title}>
        <DogGuide step={current} index={step} total={steps.length} onSkip={last ? undefined : onSkip}>
          <button type="button" className="journey-primary tour-next" onClick={last ? onSkip : onAdvance}>{last ? 'Finish' : 'Next'}</button>
        </DogGuide>
      </section>
    </div>
  }
  return <Spotlight step={current} screen={screen} onAdvance={onAdvance} onSkip={onSkip} index={step} total={steps.length} />
}
