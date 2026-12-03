# YipYip

YipYip is a pet companion Chrome extension with two activities: conversation lessons and focused work sessions. Coins and XP earned from either activity grow the same pet. The current app runs inside a phone frame in Chrome's side panel; iOS remains a future target.

## Local setup

Use Node.js 22 or newer. Run commands from `yipyip-ce/`:

```sh
npm ci
```

On first setup, create `.env` from [.env.example](.env.example), preserving any existing configuration. Set `OPENAI_API_KEY` there. Credentials stay on the server; users do not enter a key or pairing code in the extension. Keep `OPENAI_REVIEW_MODEL` a genuinely smaller/cheaper model than `OPENAI_MODEL` (default `gpt-6-luna` vs. `gpt-4.1-mini`) — it's the independent reviewer that cross-checks every conversation turn and the lesson summary, and sharing the generator's own blind spots would defeat the point.

For the Chrome extension, run the backend in a terminal (`npm run preview` starts it automatically for the web version):

```sh
npm run server
```

Build the extension:

```sh
npm run build
```

In `chrome://extensions`, enable Developer mode, select **Load unpacked**, and choose `yipyip-ce/dist`. After subsequent builds, reload the extension and reopen its sidebar. `npm run dev` watches and rebuilds source changes.

The backend defaults to `http://127.0.0.1:8787`. `VITE_AI_SERVER_URL` is the public backend origin bundled into the extension; never put credentials in a `VITE_` variable. Server environment changes require restarting the backend; client environment changes require rebuilding the extension. The developer manages backend starts, stops, and restarts.

For hosting, configure `YIPYIP_HOST` and `YIPYIP_ALLOWED_ORIGINS`, serve the backend over HTTPS, support WebSocket upgrades, and rebuild with the hosted `VITE_AI_SERVER_URL`. Origin checks and rate limits are implemented; account authentication is not.

## Current experience

The home screen keeps the original layout inside the padded phone frame: profile, **Shop · Tasks · History · Settings**, and coins across the top; stacked XP/Hunger/Mood rows and the recommended lesson below; the original 2D dog, bowl, and Dress up sticker in the lower room. Rounded cards, colorful fills, and playful type keep the bubbly cartoon style.

Shared motion adds quick hover/press feedback, smooth focus and selection changes, screen transitions, expanding details, and progress updates. All motion stays inside the phone and respects reduced-motion preferences; draggable food stays stationary until dragged.

In the web version, the complete phone frame scales down to fit the available portrait viewport, with an outer gutter and device safe-area padding. Browser viewport changes update the fit; the black outline and notch keep their original proportions. Landscape allows vertical scrolling rather than shrinking the app to an unreadable size. Lesson messages and other long panels still scroll inside the phone. Mobile layout automation checks common portrait sizes from 320 × 568 through 430 × 932; physical iOS/Android browser checks remain necessary.

Pal keeps the original mood-based poses, gentle idle sway, and equipped 2D accessories. Rubbing or clicking the dog has no effect on mood. The larger bowl sits directly on the floor, and Dress up remains a large sticker button. Reduced-motion settings disable the idle sway.

**Tasks** offers two compact pills:

- **Converse:** Build conversation skills.
- **Get tasks done:** Focus, finish, earn rewards.

### First-time guided tour

After finishing the preference survey for the first time, an interactive tour opens instead of a plain intro screen. Most steps highlight one real on-screen element — everything else is dimmed — and require an actual click on it to advance, not a generic "Next" button. "Skip tutorial" stays available on every step but the last.

The YipYip dog guides each step with a rounded speech bubble, bright accents, and a step count. A semi-transparent blue tint replaces background blur. During a lesson, the guide occupies its own slot above the scrolling conversation; messages, scrolling, and the composer stay usable. Other callouts choose space above or below the highlighted target to stay inside the phone. Reduced-motion preferences disable guide animations.

The tour follows real navigation across screens: Home → Tasks → Converse → a real lesson (type and send one real reply) → Back out through the lesson, Converse, and Tasks screens → Shop → buy a treat → Back → feed the pet. 10 coins are granted once, right when the tour starts, specifically so the Shop step is affordable.

### Conversations

The Converse screen shows today's completed/goal fraction inside a daily-goal pie and a remaining-lessons caption. Its compact Options group contains Edit focus and the All topics toggle. All topics changes color and shows a checkmark when enabled.

Lessons use a chat interface with typed or voice replies and expandable feedback. Completion requires at least three engaged, validated replies with the conversation back on track. Two consecutive off-topic or blocking replies pause the conversation; service failures do not simulate rejection. Voice replies send after a finalized transcript and a pause, and cancellation never sends.

Optional conversation visual feedback uses local face, hand, and pose models in a worker. Enabling Visual feedback (camera) first opens a framing check: fit your head, both shoulders, and upper torso into the cutout. Sustained valid framing produces a brief green confirmation, then **Continue** becomes available. **Back** turns the camera off. The live preview hides after confirmation; local background tracking continues, and only observations captured during a voice recording enter that reply’s measurements. Missing hands are unobserved, not a negative score.

The cutout is a continuous head/neck/shoulder silhouette with forgiving edge tolerance. Framing checks a visible face, both confident shoulder landmarks, and enough space below the shoulders for the upper chest. It supports seated framing and does not require the hips or waist to be visible; users do not have to fit every facial landmark into an exact circle.

If framing is lost during speech, the app waits for the final transcript before reopening the check. That reply stays unsent until you choose **Try reply again** after reframing, or **Keep reply without visuals**. Trying again discards that take; keeping it sends the words and saves a local note explaining why its visual feedback was skipped. **Back** preserves the transcript as an unsent draft and turns visual capture off. Camera interruptions, hidden pages, and stale frames invalidate the affected reply too. A brief missed detection is tolerated; returning to frame does not erase a sustained loss earlier in the same reply. No camera frames, pose landmarks, or framing metadata are sent to the AI server.

Each validated reply has one **View feedback** disclosure. For voice replies recorded with visual feedback enabled, delivery advice joins the same **What worked** and **Try next** paragraphs as conversation coaching. There is no separate body-language section, measurement disclosure, visibility percentage, or experimental adequacy score. Advice stays short: at most one observed strength and two practical next steps. Unseen hands prompt an actionable suggestion to bring gestures into view; they are never treated as proof of no movement or poor performance. Stillness can be appropriate. Upper-body advice uses actual shoulder tracking, and facial advice uses visible expression variation; neither infers emotion or confidence. Saved conversations use the same integrated view.

Short or skipped camera capture keeps an inline explanation without manufacturing assessments. Only aggregate tracking data and omission reasons are saved locally; raw frames, landmarks, and blendshapes are never persisted or sent to the AI server. Work Mode retains its separate presence/timer behavior.

Finishing a lesson shows a summary screen before returning home — engaged-reply count, fillers across voice replies, integrated delivery takeaways from the latest measured voice reply, and rewards earned — with a "Go home" action the user has to take (completion itself no longer jumps straight home). On top of that always-available local summary, the screen also shows a short AI-written overview of the whole conversation when the backend is reachable; it's reviewed by an independent, deliberately smaller/cheaper model before being shown, and silently falls back to the local-only version if the AI call fails for any reason.

### App wording

Use short, warm, encouraging wording: name the action, offer one achievable next step, and celebrate specific effort or progress. Avoid guilt, empty praise, hype, and long pep talks. The tutorial uses the dog’s first-person narrator voice; the step count stands alone without a “YipYip guide” label. Keep privacy details and experimental camera notices explicit.

New AI conversation replies are limited to 320 characters. Each feedback point is limited to 160 characters, evidence excerpts to 120, and each lesson-summary point to 200. Longer candidates go through the existing correction loop before independent review; they are never cut off mid-sentence for display. Saved conversations retain their original wording. Task-generation prompts also request short titles, descriptions, and action steps.

### Work sessions

The work landing screen chooses an open-ended question and offers three animated setup modals:

| Choice | Behavior |
| --- | --- |
| Create Task | Enter a title and duration; optionally add notes and checklist steps. |
| Suggest Task | Describe a task, then review and edit the AI-proposed title, time, and steps. |
| No Task, Just Work | Choose a duration and start a timer without a saved task. |

New task forms lead with **Start session**, which saves and starts the task. **Save for later** saves without starting; editing an existing task uses **Save changes**. Notes and steps live under Details & steps. Task cards emphasize title, duration, and Start, with notes, checklists, Edit, and Delete under Details.

The active session uses blue surfaces, a progress ring around the pet and countdown, and coin/XP chips. Pause/Resume and Finish remain prominent. Checklist steps and extra controls expand when needed. Finish and Stop open animated confirmation modals over the session. Motivational check-ins and their settings have been removed.

Durations are whole minutes from 1 to 480. Tasks support up to 12 checklist steps. Checked steps persist, but checking a step never awards rewards or automatically finishes a task. Reaching zero also does not auto-complete or pay rewards; the user confirms Finish. Stop ends the session without rewards.

### Optional Work Mode

All three setup flows offer the Work Mode toggle. Saved tasks retain their choice. Work Mode checks the camera before starting and uses local face detection to keep the timer accountable to being in frame.

- Standard work earns 1 coin and 1 XP per full minute counted.
- Work Mode earns 2 coins and 2 XP per full minute counted.
- Leaving frame pauses counted time; returning resumes it unless the user manually paused.
- Keep the Work screen open for detection. Closing it, hiding the document, camera failure, or stalled frames stops continued unattended counting.
- Camera frames and landmarks are not stored or uploaded. Work Mode requests video only, not microphone access. Face presence is not proof that a task is being completed.

Presence is sampled every 200 ms with an 800 ms departure grace period. The background timer limits counted time to a two-second presence lease, so closing the UI cannot leave a doubled timer running indefinitely. Manual pause requires explicit Resume. The model and WASM runtime are bundled locally; see [the detector asset notes](assets/mediapipe/README.md).

### Rewards and history

Eligible conversation attempts earn 10 coins, 30 XP, and 5 mood points once. Work rewards use `floor(counted seconds / 60)` multiplied by 1 or 2; they are capped by the planned duration and granted once by the serialized background worker.

After successful task or conversation completion, the app returns to the pet's home screen. A phone-style reward notification slides in at the top, stays for five seconds, then fades/slides out over 260 ms. It displays the saved reward amounts. Duplicate completion events do not replay it, and already-collected conversation rewards are not presented as newly earned.

History consolidates Conversations and Work tabs. Work keeps the latest 100 completed sessions, including duration, rewards, and checklist snapshots. Earlier video practice retains its separate 20-recording limit. Viewing history never grants another reward.

## Persistence and services

- `chrome.storage.local`: pet state, preferences, cosmetics, work tasks, active session, and work history.
- IndexedDB: conversation drafts, attempts, completions, and earlier recordings. Existing `dopal-lessons` and `dopal-practice` names remain for compatibility.
- AI server: `POST /api/turn`, `POST /api/lesson-summary`, `POST /api/task-plan`, `POST /api/transcribe`, and the `/api/voice` WebSocket relay.
- No account or cloud history sync is implemented.

Messages, task descriptions, and voice audio may be processed by the configured AI service. Camera video stays local. Do not describe all media as staying on-device.

## Verification

Follow TDD for behavior changes: write a meaningful failing test, implement, then rerun the relevant tests and required checks. Run the full suite when the change affects shared behavior.

```sh
npm test
npm run coverage
npm run build
git diff --check
```

The latest full suite passed 355 tests on December 3, 2026, including framing, movement aggregation, qualitative delivery suggestions, combined feedback, and legacy history compatibility. A custom test loader makes `.jsx` components directly importable with jsdom; `npm run coverage` reports coverage across the app. Physical-camera accuracy and live-provider quality are not established by synthetic tests. The production build packages local face, hand, and pose models and a classic tracking worker. Browser checks have verified real model startup, framing acceptance for a supplied screenshot, and synthetic recording-to-feedback flows.

### Live preview with hot reload

```sh
npm run preview
```

Opens the app at `http://localhost:4173/` with hot reload. **Real AI responses, microphone, and camera are enabled by default.** `npm run preview` automatically starts the local backend using the server-only `.env`. Set `OPENAI_API_KEY` there once. An existing YipYip backend is reused; stopping preview only stops the backend it started. Restart preview after backend code or `.env` changes. If you started the backend separately, restart that process yourself. Older backends without the health endpoint must be restarted once before they can be reused. Vite restarts share a backend lease, so closing the old preview cannot stop the backend used by its replacement. The reviewer defaults to `gpt-6-luna`; ensure your configured model is available to your API key. Correction attempts regenerate from the real transcript and validation errors without treating rejected assistant drafts as conversation messages. Browser permissions are requested when you use voice or camera features. The browser version stores progress locally through a Chrome API shim, separately from the extension.

A hosted `VITE_AI_SERVER_URL` is used directly without starting a local backend.

Both `http://localhost:4173` and `http://127.0.0.1:4173` are accepted by the backend's default origin checks. If you set `YIPYIP_ALLOWED_ORIGINS`, include the preview origin you use in that explicit allowlist. `VITE_AI_SERVER_URL` can point to another backend; credentials always stay on the server. Backend failures show the normal retry message; the preview does not silently substitute fake replies.

For deterministic UI testing without real AI or media, open `http://localhost:4173/?mock=1`. Fixture queries such as `work=1` or `cosmetics=unlocked` can be combined with `mock=1`. The static harness below remains mocked by default.

### Mock browser preview

```sh
npm run build
node scripts/browser-fixture.js
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist
```

Open `http://127.0.0.1:4173/test-room.html`. This is the static, mocked test version; it requires a rebuild to pick up changes. Useful for `--work-camera`/`--visual-camera` builds (below), which the dev server doesn't support.

**The static harness and `?mock=1` are not live AI tests.** Their task-planning response is always “Tidy my room,” regardless of input, and conversation replies are mocked. Test real AI through the default `npm run preview` page or the extension with the backend running. A `Not found` response from `/api/task-plan` can mean the running backend predates the route and needs a developer restart.

| Preview query | Purpose |
| --- | --- |
| `?work=1` | Work UI with separate mock pet/work state. |
| `?work=1&rewards=1` | Separate reward-flow state, initially seeded with counted work time. |
| `?work=1&planfail=1` | Task-suggestion service failure. |
| `?deny=1` | Denied media access. |
| `?livevoice=1&fillers=1` | Synthetic streaming voice and filler feedback. |
| `?cosmetics=unlocked` / `?cosmetics=locked` | Separate wardrobe states for purchase and level checks. |

Fixtures persist test data, so seeded state is not recreated on every reload. The reward preset uses `yipyip-rewards-test-state` in preview localStorage; clear only that test key to reseed it. Preview conversation storage uses its mock storage/IndexedDB paths; it is not the extension's production data.

For deterministic camera-presence transitions:

```sh
node scripts/browser-fixture.js --work-camera
```

This builds the explicit `camera-test` mode and replaces the detector with a test control for face in frame/away. It still uses synthetic video. The ordinary preview keeps the production detector, which will not detect a face in the fixture's text-only canvas.

For deterministic framing overlays and measured reply summaries, run `node scripts/browser-fixture.js --visual-camera`. This explicit `visual-test` build injects face/hand/pose observations aligned with the cutout. Add `?work=1&livevoice=1&framingloss=1` to simulate a shoulder leaving the guide during speech, then returning before the transcript finishes; omit `framingloss` for a valid reply. This checks UI flow and the recording-to-summary handoff, not model accuracy. The ordinary preview retains the real vision worker; text-only synthetic video cannot pass its real body-framing check.

Always run `npm run build` after preview testing, before loading or sharing `dist/`. This removes the harness, mock APIs, and test detector. Do not distribute a `camera-test` or `visual-test` build.

## Source map

| Location | Purpose |
| --- | --- |
| `src/App.jsx` | Home, navigation, completion routing, reward notification placement, guided-tour state. |
| `src/tasks/` | Tasks activity chooser. |
| `src/lessons/` | Converse feed, chat, validation eligibility, history, lesson persistence, and the post-lesson summary screen. |
| `src/tutorial/` | The interactive, click-driven guided tour shown after first-time onboarding. |
| `src/work/` | Task planning UI, checklists, timer model, local camera presence, and work history. |
| `src/visual/` | Optional conversation camera capture, worker-based face/hand tracking, live overlays, local per-reply summaries, and the experimental (synthetic-trained) adequacy estimate. |
| `src/rewards/` | Completion presentation and timed phone notifications. |
| `src/background/index.js` | Serialized state mutations and reward application. |
| `src/media/` | Shared device permissions and voice capture. |
| `src/pet/` | Pet appearance, cosmetics, ownership, and equipment. |
| `server/` | AI planning, conversation validation, lesson-summary generation/review, transcription, and voice relay. |
| `scripts/train-body-language-model.mjs` | Regenerates the body-language adequacy model from synthetic feature data. |
| `tests/` | Automated tests, shared test infrastructure (jsdom mounting, fake IndexedDB, the JSX-import loader), and browser-only fixtures. |
| `src/legacy/productivity/` | Preserved original implementation; not the active work experience. |

`yipyip-ce/` is a regular folder in the parent repository, not a submodule. Local handoff files `CLAUDE.md`, `NOTES.md`, and `DEVELOPMENT_NOTES.md` are ignored by Git; this README is the shared setup and behavior reference. Do not commit or push unless requested.

### Revisit session summaries

In **History → Conversations**, choose a date and tap **Summary feedback** beneath a completed lesson. The recap opens without calling the AI service or granting rewards again. New sessions retain their reviewed AI overview locally when it becomes available; older sessions rebuild a recap from saved reply feedback and available delivery observations. **Back to history** returns to the selected day. Work sessions retain their saved work summaries in the Work tab. **Get tasks done** carries a small **Testing** badge, including when a session is available to resume.
