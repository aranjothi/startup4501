import test from 'node:test'
import assert from 'node:assert/strict'
import { createFakeIndexedDB } from './fakeIndexedDB.js'

globalThis.indexedDB = createFakeIndexedDB()
let listener
const data = {
  userState: {
    id: 'existing-user', coins: 10, treats: 2,
    pet: { name: 'Original Pal', level: 4, xp: 80, hunger: 65, mood: 70, lastDecayAt: Date.now() },
  },
  tasks: [{ id: 'old-task', title: 'Keep for later' }],
}
const event = () => ({ addListener() {} })
globalThis.chrome = {
  runtime: {
    id: 'yipyip-test', onInstalled: event(), onStartup: event(),
    onMessage: { addListener(fn) { listener = fn } },
  },
  storage: { local: {
    async get(key) {
      // Yield to exercise competing read-modify-write requests.
      await new Promise(resolve => setTimeout(resolve, 2))
      return { [key]: structuredClone(data[key]) }
    },
    async set(value) { Object.assign(data, structuredClone(value)) },
  } },
  alarms: { onAlarm: event() },
}
await import('../src/background/index.js')
const send = message => new Promise(resolve => listener(message, { id: 'yipyip-test' }, resolve))

test('loading the new app preserves existing pet and legacy task progress', async () => {
  const response = await send({ type: 'GET_STATE' })
  assert.equal(response.payload.pet.name, 'Original Pal')
  assert.equal(response.payload.pet.level, 4)
  assert.equal(response.payload.pet.xp, 80)
  assert.equal(response.payload.coins, 10)
  assert.equal(data.tasks[0].id, 'old-task')
})
test('simultaneous purchases cannot spend the same coins twice', async () => {
  const responses = await Promise.all([send({ type: 'BUY_TREAT' }), send({ type: 'BUY_TREAT' })])
  assert.equal(responses.filter(response => response.type === 'BUY_TREAT_SUCCESS').length, 1)
  assert.equal(responses.filter(response => response.type === 'BUY_TREAT_FAILED').length, 1)
  assert.equal(data.userState.coins, 0)
  assert.equal(data.userState.treats, 3)
})
test('renaming a pet cannot modify its coins or level', async () => {
  await send({ type: 'RENAME_PET', payload: { name: 'New Pal', coins: 1000, level: 100 } })
  assert.equal(data.userState.pet.name, 'New Pal')
  assert.equal(data.userState.coins, 0)
  assert.equal(data.userState.pet.level, 4)
})
test('completing the tutorial persists without touching coins or pet progress', async () => {
  const response = await send({ type: 'COMPLETE_TUTORIAL' })
  assert.equal(response.payload.tutorialSeen, true)
  assert.equal(data.userState.tutorialSeen, true)
  assert.equal(data.userState.coins, 0)
  assert.equal(data.userState.pet.xp, 80)
})
test('legacy free-form reward requests are no longer supported', async () => {
  const response = await send({ type: 'ADD_COINS', payload: { coins: 10000, xp: 10000 } })
  assert.equal(response.type, 'ERROR')
  assert.equal(data.userState.coins, 0)
  assert.equal(data.userState.pet.xp, 80)
})
test('starting the tutorial grants its one-time coins exactly once, even if requested twice', async () => {
  const before = data.userState.coins
  const results = await Promise.all([send({ type: 'START_TUTORIAL' }), send({ type: 'START_TUTORIAL' })])
  assert.equal(data.userState.coins, before + 10)
  assert.equal(results[0].payload.tutorialCoinsGranted, true)
  await send({ type: 'START_TUTORIAL' })
  assert.equal(data.userState.coins, before + 10)
})
test('cosmetic purchase messages ignore supplied prices and serialize duplicate buys', async () => {
  data.userState.coins = 40
  const results = await Promise.all([
    send({ type: 'BUY_COSMETIC', payload: { id: 'coral-bow', cost: 0 } }),
    send({ type: 'BUY_COSMETIC', payload: { id: 'coral-bow', cost: 0 } }),
  ])
  assert.equal(results.filter(result => result.error).length, 1)
  assert.equal(data.userState.coins, 20)
  assert.deepEqual(data.userState.ownedCosmetics, ['coral-bow'])
  assert.equal(data.userState.pet.cosmetics, undefined)
})
test('background rejects unowned equips and applies owned equipment without spending', async () => {
  assert.ok((await send({ type: 'EQUIP_COSMETIC', payload: { id: 'gold-crown' } })).error)
  assert.ok((await send({ type: 'BUY_COSMETIC', payload: { id: 'blue-cap' } })).error)
  const equipped = await send({ type: 'EQUIP_COSMETIC', payload: { id: 'coral-bow', coins: 999 } })
  assert.equal(equipped.payload.pet.cosmetics.neck, 'coral-bow')
  assert.equal(equipped.payload.coins, 20)
  const removed = await send({ type: 'EQUIP_COSMETIC', payload: { id: null, slot: 'neck' } })
  assert.deepEqual(removed.payload.pet.cosmetics, {})
  assert.deepEqual(removed.payload.ownedCosmetics, ['coral-bow'])
})
test('work messages save reviewed tasks and serialize completion rewards exactly once', async () => {
  const saved = await send({ type: 'SAVE_WORK_TASK', payload: { title: 'Read', description: '', minutes: 10, steps: ['Read a chapter'] } })
  assert.ok(saved.payload?.work?.tasks?.length)
  const id = saved.payload.work.tasks.at(-1).id
  await send({ type: 'START_WORK', payload: { id } })
  data.userState.work.active.runningSince = Date.now() - 120000
  const before = data.userState.coins
  const payload = { sessionId: data.userState.work.active.id }
  const results = await Promise.all([send({ type: 'FINISH_WORK', payload }), send({ type: 'FINISH_WORK', payload })])
  assert.equal(results.filter(result => !result.error).length, 1)
  assert.equal(data.userState.coins, before + 2)
})

test('a delayed completion cannot finish a replacement work session', async () => {
  const first = await send({ type: 'START_WORK', payload: { title: 'First session', minutes: 10 } })
  const oldId = first.payload.work.active.id
  await send({ type: 'STOP_WORK', payload: { sessionId: oldId } })
  const second = await send({ type: 'START_WORK', payload: { title: 'New session', minutes: 20 } })
  const newId = second.payload.work.active.id
  const coins = second.payload.coins
  const delayed = await send({ type: 'FINISH_WORK', payload: { sessionId: oldId } })
  assert.match(delayed.error, /session has changed/)
  assert.equal(data.userState.work.active.id, newId)
  assert.equal(data.userState.coins, coins)
})

test('checklist messages persist partial progress and repeated checks never pay rewards', async () => {
  const saved = await send({ type: 'SAVE_WORK_TASK', payload: { title: 'Checklist test', description: '', minutes: 10, steps: ['Read', 'Write'] } })
  const id = saved.payload.work.tasks.at(-1).id
  const before = saved.payload.coins
  const payload = { id, stepIndex: 0, stepText: 'Read', completed: true }
  const results = await Promise.all([send({ type: 'SET_WORK_STEP', payload }), send({ type: 'SET_WORK_STEP', payload })])
  assert.ok(results.every(result => !result.error))
  const loaded = await send({ type: 'GET_WORK' })
  assert.deepEqual(loaded.payload.work.tasks.find(task => task.id === id).completedSteps, [0])
  assert.equal(loaded.payload.coins, before)
})

test('completed work history persists its checklist and XP; viewing it cannot grant rewards again', async () => {
  const current = await send({ type: 'GET_WORK' })
  if (current.payload.work.active) await send({ type: 'STOP_WORK', payload: { sessionId: current.payload.work.active.id } })
  const saved = await send({ type: 'SAVE_WORK_TASK', payload: { title: 'History task', description: '', minutes: 10, steps: ['Read', 'Write'] } })
  const id = saved.payload.work.tasks.at(-1).id
  await send({ type: 'SET_WORK_STEP', payload: { id, stepIndex: 0, stepText: 'Read', completed: true } })
  await send({ type: 'START_WORK', payload: { id } })
  data.userState.work.active.runningSince = Date.now() - 91000
  const completed = await send({ type: 'FINISH_WORK', payload: { sessionId: data.userState.work.active.id } })
  const entry = completed.payload.work.history.at(-1)
  assert.equal(entry.xp, 1)
  assert.deepEqual(entry.checklist, { steps: ['Read', 'Write'], completedSteps: [0] })
  const loaded = await send({ type: 'GET_WORK' })
  assert.deepEqual(loaded.payload.work.history.at(-1), entry)
  assert.equal(loaded.payload.coins, completed.payload.coins)
})

test('Work Mode presence persists and doubled completion rewards are serialized exactly once', async () => {
  const started = await send({ type: 'START_WORK', payload: { title: 'Camera work', minutes: 10, workMode: true } })
  const sessionId = started.payload.work.active.id
  const present = await send({ type: 'REPORT_WORK_PRESENCE', payload: { sessionId, present: true } })
  assert.equal(present.payload.work.active.workMode, true)
  assert.ok(present.payload.work.active.presenceAt)
  assert.ok((await send({ type: 'REPORT_WORK_PRESENCE', payload: { sessionId: 'old', present: true } })).error)
  // Seed time already verified by the camera, leaving the completion race real.
  data.userState.work.active.elapsedSeconds = 120
  data.userState.work.active.runningSince = null
  const before = data.userState.coins
  const results = await Promise.all([send({ type: 'FINISH_WORK', payload: { sessionId } }), send({ type: 'FINISH_WORK', payload: { sessionId } })])
  assert.equal(results.filter(result => !result.error).length, 1)
  assert.equal(data.userState.coins, before + 4)
  assert.equal(data.userState.work.history.at(-1).xp, 4)
})

test('setting a learning profile validates it before saving, without touching coins or pet progress', async () => {
  const rejected = await send({ type: 'SET_LEARNING_PROFILE', payload: { topics: [], confidence: 'starting', dailyGoal: 1 } })
  assert.equal(rejected.type, 'ERROR')
  assert.equal(data.userState.learningProfile, undefined)
  const accepted = await send({ type: 'SET_LEARNING_PROFILE', payload: { topics: ['everyday', 'everyday'], confidence: 'building', dailyGoal: 2 } })
  assert.deepEqual(accepted.payload.learningProfile.topics, ['everyday'])
  assert.equal(data.userState.learningProfile.confidence, 'building')
})

test('using a treat feeds the pet once and is refused with no treats or an already full pet', async () => {
  const before = data.userState.treats
  const fed = await send({ type: 'USE_TREAT' })
  assert.equal(fed.type, 'USE_TREAT_SUCCESS')
  assert.equal(data.userState.treats, before - 1)
  data.userState.treats = 0
  assert.match((await send({ type: 'USE_TREAT' })).error, /Pick up a treat/)
  data.userState.treats = 5
  data.userState.pet.hunger = 100
  assert.match((await send({ type: 'USE_TREAT' })).error, /already well fed/)
  assert.equal(data.userState.treats, 5)
})

test('completing a practice recording rewards it once and rejects a session that never qualified', async () => {
  const { saveSession } = await import('../src/practice/sessionStore.js')
  await saveSession({ id: 'practice-1', scenarioId: 'everyday', createdAt: Date.now(), duration: 30, blob: { size: 2000 } })
  const before = data.userState.coins
  const results = await Promise.all([send({ type: 'COMPLETE_PRACTICE', payload: { sessionId: 'practice-1' } }), send({ type: 'COMPLETE_PRACTICE', payload: { sessionId: 'practice-1' } })])
  assert.equal(results.filter(result => result.type === 'PRACTICE_COMPLETED' && result.awarded).length, 1)
  assert.equal(data.userState.coins, before + 10)
  assert.equal((await send({ type: 'COMPLETE_PRACTICE', payload: { sessionId: 'missing' } })).type, 'ERROR')
})

test('completing a lesson attempt rewards it once and rejects one that never qualified', async () => {
  const { saveAttempt } = await import('../src/lessons/lessonStore.js')
  const engaged = id => ({ id, role: 'user', content: 'A real reply', validated: true, assessmentVersion: 2, engagement: { latest: 'engaged', previous: 'none' }, outcome: 'continue', feedback: { strength: 'Good.' } })
  const attempt = await saveAttempt({ id: 'lesson-attempt-1', lessonId: 'everyday-1', startedAt: Date.now(), messages: [
    { id: 'm1', role: 'assistant', content: 'Hey! How has your week been so far?' }, engaged('u1'),
    { id: 'm2', role: 'assistant', content: 'And?' }, engaged('u2'),
    { id: 'm3', role: 'assistant', content: 'More?' }, engaged('u3'),
  ] }, true)
  const before = data.userState.coins
  const results = await Promise.all([send({ type: 'COMPLETE_LESSON', payload: { attemptId: attempt.id } }), send({ type: 'COMPLETE_LESSON', payload: { attemptId: attempt.id } })])
  assert.equal(results.filter(result => result.type === 'LESSON_COMPLETED' && result.awarded).length, 1)
  assert.equal(data.userState.coins, before + 10)
  assert.equal((await send({ type: 'COMPLETE_LESSON', payload: { attemptId: 'missing' } })).type, 'ERROR')
})

test('a brand-new profile with no saved state starts from the default pet and decays hunger and mood over elapsed time', async () => {
  delete data.userState
  const response = await send({ type: 'GET_STATE' })
  assert.equal(response.payload.pet.name, 'Pal')
  assert.equal(response.payload.pet.level, 1)
  assert.equal(response.payload.coins, 0)
  data.userState.pet.lastDecayAt = Date.now() - 60000
  data.userState.pet.hunger = 50
  const decayed = await send({ type: 'GET_STATE' })
  assert.ok(decayed.payload.pet.hunger < 50)
})

test('retired petting requests cannot grant mood or change earned progress', async () => {
  data.userState.pet.mood = 40
  data.userState.pet.lastDecayAt = Date.now()
  const before = structuredClone(data.userState)
  const result = await send({ type: 'PET_PET', payload: { mood: 100, coins: 1000, xp: 1000 } })
  assert.equal(result.type, 'ERROR')
  assert.match(result.error, /Unknown request/)
  assert.ok(data.userState.pet.mood <= before.pet.mood)
  assert.equal(data.userState.coins, before.coins)
  assert.equal(data.userState.pet.xp, before.pet.xp)
  assert.equal(data.userState.treats, before.treats)
})
