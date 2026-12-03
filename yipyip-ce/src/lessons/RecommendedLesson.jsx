import { useState } from 'react'
import TopicIcon from './TopicIcon'

const PALETTES = [
  { background: '#fff2c7', text: '#75542d', label: '#957140', border: '#e3c47e' },
  { background: '#e5f5ed', text: '#2d6a5c', label: '#527e70', border: '#add2bc' },
  { background: '#e5efff', text: '#355d9a', label: '#617fa7', border: '#a9c8eb' },
  { background: '#ffedf0', text: '#91556a', label: '#9b6a7a', border: '#e4b5c5' },
]

export default function RecommendedLesson({ lesson, onOpen }) {
  // Keep the random choice steady through state refreshes and pet animations.
  const [palette] = useState(() => PALETTES[Math.floor(Math.random() * PALETTES.length)])
  return <button className="recommended-lesson" data-topic={lesson.topicId} onClick={() => onOpen(lesson.id)} style={{ '--recommend-bg': palette.background, '--recommend-text': palette.text, '--recommend-label': palette.label, '--recommend-border': palette.border }}>
    <span>Next recommended lesson</span><strong>{lesson.title}</strong><span className="recommended-topic-icon topic-icon-badge"><TopicIcon topicId={lesson.topicId} /></span>
  </button>
}
