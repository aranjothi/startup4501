import { FiArrowRight, FiMessageCircle, FiMic, FiTrendingUp } from 'react-icons/fi'
import happy from '../assets/pet/happy.png'
import './Journey.css'

export default function Welcome({ onStart }) {
  return <section className="welcome-screen" aria-label="Welcome to YipYip">
    <span className="welcome-brand"><FiMessageCircle aria-hidden="true" />YipYip</span>
    <div className="welcome-illustration" aria-hidden="true">
      <span className="welcome-orbit orbit-one"><FiMessageCircle /></span>
      <span className="welcome-orbit orbit-two"><FiMic /></span>
      <span className="welcome-mini-bubble"><i /><i /><i /></span>
      <div className="welcome-pet-disc"><img src={happy} alt="" /></div>
    </div>
    <div className="welcome-copy"><h1>Practice everyday<br />conversations.</h1><p>Reply by text or voice.<br />Build confidence, one chat at a time.</p></div>
    <div className="welcome-features"><span><FiMessageCircle />Text</span><span><FiMic />Talk</span><span><FiTrendingUp />Grow</span></div>
    <button className="journey-primary" onClick={onStart}>Let’s get started <FiArrowRight aria-hidden="true" /></button>
    <p className="welcome-footnote">A little practice. A happy pal.</p>
  </section>
}
