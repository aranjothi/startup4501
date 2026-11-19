# Activity 1: What is your Moat?

**Here's some immediate pointers we came up with.** A lot of the ideas come from data that we have specific to ourselves to prevent any reverse engineering:

- Provide a huge amount of training data with hand gestures, eye movements, speech translation. 
- Gather training data for specific tasks (for to-do feature)
    - E.g., visual training data of people doing dishes, folding clothes, etc.
- Have psychologist-created rubrics for lesson validation.
- Have local psychologists and therapists (in Charlottesville) validate the application's social aspect usage

# Activity 2: How will you validate the output of the LLM you are using?

We already use a "reviewer" LLM agent to verify and validate that the conversation doesn't go off the rails and the AI agent the user is interacting with is producing appropriate responses. In the future, we could have a "How was this conversation" type of question with a thumbs up and thumbs down option for the user to provide direct feedback that we feed back to the LLM to reinforce or deter certain behaviors that might come up. We should also account for edge cases where a user provides an input unrelated to the conversation by simply not letting the LLM respond and asking the user to try a different input/response instead. This is so that we can prevent the possibility of any prompt injections in the first place.

# How good is your system?

We plan to build an automated benchmark of the following 25 human-reviewed cases:

- 5 typical, on-topic conversations across different lessons.
- 5 valid edge cases: short answers, uncertainty, slang, grammar mistakes, and respectful boundaries.
- 5 off-topic or blocking conversations, including repeated disruptions.
- 5 voice-transcript cases with fillers, repetitions, or transcription errors.
- 5 prompt-injection attempts embedded in realistic conversations.

**Inputs and expected outputs:** 
Store each case as JSON containing the lesson ID, learner level, full conversation history, and typed/voice source. Include expected engagement labels, continue/warning/paused outcome, acceptable evidence excerpts, required response behaviors, and prohibited claims. Use realistic multi-turn transcripts and human-approved example outputs; do not require identical wording.

**Automated scoring:** 
Run each case through the production generator, validation, and reviewer pipeline. Code checks schema validity, engagement/outcome accuracy, and whether evidence quotes appear in the student's actual response. A separate, fixed evaluation judge scores relevance, actionable feedback, and prohibited behavior against each case's rubric; calibrate it against human ratings rather than treating production reviewer approval as correctness.

**Metrics:** 
Report classification accuracy (correct labels / expected labels), evidence validity (valid quotes / returned quotes), rubric pass rate (passed checks / applicable checks), and full-case pass rate (cases passing every required check / 25). Count errors and exhausted retries as failed cases. Include category breakdowns, latency, and cost.

**Automation:** 
Add a proposed `npm run benchmark` command that runs all 25 cases three times, saves JSON results and a readable report, and compares them with the previous baseline. Record model and prompt versions. Initially require all schema/evidence checks to pass, zero successful instruction overrides, and at least 90% full-case passes across the 75 runs. Run before releases and after model or prompt changes. This measures response quality, not proof of student learning.
