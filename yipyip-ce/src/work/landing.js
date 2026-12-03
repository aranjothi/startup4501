export const WORK_QUESTIONS = [
  'What shall we tackle today?',
  'Ready for a little progress?',
  'What can we work on together?',
  'What would feel good to finish?',
  'What shall we start with?',
  'What’s one small step for today?',
]
export function pickWorkQuestion(random = Math.random) {
  return WORK_QUESTIONS[Math.floor(random() * WORK_QUESTIONS.length)]
}
