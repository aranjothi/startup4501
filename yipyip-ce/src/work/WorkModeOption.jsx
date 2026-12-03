import { FiCamera } from 'react-icons/fi'

export default function WorkModeOption({ checked = false, onChange, disabled }) {
  return <button type="button" className="work-mode-option" aria-pressed={checked} disabled={disabled}
    aria-label="Work Mode: 2× coins and XP" aria-description="Use your camera for double rewards. The timer pauses when you leave the frame."
    title="Camera on: 2× coins and XP. Timer pauses when you leave the frame." onClick={() => onChange(!checked)}>
    <FiCamera aria-hidden="true" /><span>Work Mode</span><strong>2×</strong>
  </button>
}
