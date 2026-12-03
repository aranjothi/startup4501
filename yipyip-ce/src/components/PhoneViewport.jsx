import { useLayoutEffect, useRef, useState } from 'react'

const WIDTH = 360, HEIGHT = 679

export function fitPhone(width, height, landscape = false) {
  const scale = Math.max(0, Math.min(1, width / WIDTH, landscape ? 1 : height / HEIGHT))
  return { scale, width: WIDTH * scale, height: HEIGHT * scale }
}

// Keep the artwork's original coordinate system, but reserve only its visible
// footprint. Browser controls, safe areas and the keyboard can resize this box.
export default function PhoneViewport({ children }) {
  const viewport = useRef(null)
  const [layout, setLayout] = useState({ ...fitPhone(WIDTH, HEIGHT), landscape: false })
  useLayoutEffect(() => {
    const element = viewport.current
    const visual = window.visualViewport
    function measure() {
      // Respect deliberate pinch zoom instead of shrinking the app to undo it.
      if (visual?.scale > 1) return
      const style = window.getComputedStyle(element)
      const inset = property => parseFloat(style[property]) || 0
      const outerWidth = element.clientWidth || window.innerWidth
      const outerHeight = Math.min(element.clientHeight || window.innerHeight, visual?.height || Infinity)
      const width = Math.max(0, outerWidth - inset('paddingLeft') - inset('paddingRight'))
      const height = Math.max(0, outerHeight - inset('paddingTop') - inset('paddingBottom'))
      const orientation = window.screen?.orientation?.type
      const landscape = outerWidth > outerHeight && (!orientation || orientation.startsWith('landscape'))
      const next = { ...fitPhone(width, height, landscape), landscape }
      setLayout(previous => previous.scale === next.scale && previous.landscape === landscape ? previous : next)
    }
    measure()
    const observer = window.ResizeObserver ? new window.ResizeObserver(measure) : null
    observer?.observe(element)
    window.addEventListener('resize', measure)
    visual?.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
      visual?.removeEventListener('resize', measure)
    }
  }, [])
  return <div ref={viewport} className={`phone-viewport${layout.landscape ? ' phone-viewport-landscape' : ''}`}>
    <div className="phone-fit" style={{ width: layout.width, height: layout.height, '--phone-scale': layout.scale }}>
      {children}
    </div>
  </div>
}
