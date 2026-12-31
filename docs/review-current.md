# Daymark · Second product and code review

> This review records the build before the next round of changes. See the [current guide](../README.md#protect-commitments-and-restart-a-day) for protected planning, day rescue, shorter sprints, weekly Insights and soundscapes. The original findings and test counts below are historical.

**Overall 8/10.** The most successful moment is a glance at [Today](iphone.jpg). The activity, phone rule and finish time fit together. A scheduled sprint takes one tap. The next step is to preserve that simplicity when a day changes, especially when your carefully chosen task competes with the generic sprint timer.

I scored the implementation after the release protections in this review. A 9 means the primary task works with little friction in the tested scenarios. A 7 means a recurring workaround or decision remains. The overall score gives most weight to acting quickly and trusting the plan. These are engineering and design judgments. They do not measure clinical effectiveness or prove a reduction in phone use.

## Findings in priority order

1. **High · A sprint can hide the actual decision and run past a commitment.** I tried a custom focus block called “Write chapter four” at 11:27 with three minutes left. Both browsers changed the instruction to “Focus sprint” until 11:52. The saved record survived. The problem is that the person who made the decision has to remember it again. [Banner](../src/main.tsx#L126) and [session selection](../src/model.ts#L293). Keep the title and cue for a sprint launched from that block. Offer **Start 3 min** near its end. Keep longer overrides in Quick start.
2. **High · Replanning can replace recurring edits.** A software release now preserves existing tasks. A separate, deliberate **Use this plan** action regenerates the seven days, clears their checkmarks and can replace the repeating template. The [preview](../src/planning.tsx#L231) gives a general warning. [Applying the plan](../src/model.ts#L249) assigns fresh IDs. Show exactly which edits would change and offer **Keep my edits**, with protected blocks taking priority. An explicit replacement should be reversible.
3. **Medium · Editing the routine takes too much scrolling.** In a 393 × 852 phone viewport, the first Week row started around 563 CSS pixels from the top. In Routines it started around 702. Just one complete routine row fit above the bottom navigation. [Week](../src/planning.tsx#L423) and [Routines](../src/planning.tsx#L509). Move the repeated instructions into help, and let the phone-free window list collapse to a summary. Aim for three complete routine rows with normal text.
4. **Medium · Insights accepts inconsistent numbers.** Both browsers accepted 60 total minutes with two apps at 50 minutes each. The [validator](../src/options.tsx#L447) checks each entry independently. Warn when the sum exceeds the total and ask whether entries overlap. Add an optional weekly count of days with a completed walk. Label it as self-reported and leave missing days unknown.
5. **Medium · A second tab can interrupt drafting.** Saved changes propagate. A schedule change in another tab closes the open editor to prevent an old draft from replacing a newer task. The [app](../src/main.tsx) should retain that draft in memory and show the two versions if they conflict. Keep unrelated drafts open.

## Module ratings

| Module | Score | Evidence and next improvement |
| --- | ---: | --- |
| [Today and full-screen banner](../src/main.tsx#L126) | 9/10 | One readable instruction, a strong phone-free cue and a distinct [evening scene](evening.png). Preserve the task during timed work. |
| [Quick sessions](../src/main.tsx#L546) | 7.5/10 | Sessions survive reload and yield to the schedule after expiry. Bound the suggested duration by the next commitment. |
| [Week generator](../src/planning.tsx#L231) | 7/10 | A few answers produce a useful week. Show the difference between the current week and the proposed one, including lost checkmarks. |
| [Schedule rules](../src/model.ts#L249) | 8.5/10 | Overnight windows, sleep hours, completed days and calendar boundaries have regression tests. Add tests for a custom block inside each repeated or skipped daylight-saving hour. |
| [Week and block editor](../src/planning.tsx#L423) | 8/10 | Dragging has button alternatives and edit scope is now explicit. Add **Also repeat on Thursdays** with a preview of the affected dates. |
| [Routines and phone-free windows](../src/planning.tsx#L509) | 7.5/10 | Independent windows combine with block rules. Show which rule applied and when phone-free time ends. Put the schedule higher on the phone. |
| [Alerts and calendar](../src/device.ts#L213) | 7/10 | Calendar exports work without a server. An import stays fixed after the plan changes. Show a stale-export indicator and a preview of the next three alerts. |
| [Focus music and mixer](../src/sound/player.tsx#L276) | 9/10 | Three immediate choices, remembered preference and a separate advanced panel. Show the chosen track before enabling audio on the banner. |
| [Audio engine and 8D](../src/sound/engine.ts) | 8.5/10 | Signal, loops, [stereo motion](../src/sound/spatial.ts), interruptions and fallback are tested. Check physical headphone disconnect, a call and a locked-screen sprint. |
| [Insights](../src/options.tsx#L372) | 6/10 | Manual logging costs phone time and measures little about the outdoor goal. Make completed walks visible without asking for more input. |
| [Settings and recovery](../src/options.tsx#L79) | 8/10 | Recovery offers confirmation and export. Add a task-by-task comparison and an option to restore the schedule without replacing insights. |
| [Device storage](../src/storage.ts) | 8.5/10 | Stable address, checked writes, strict validation and local recovery copies. Move frequent visible-time samples out of the main plan document as history grows. |
| [Offline installation](../scripts/worker.js) | 8.5/10 | The planner works before music finishes downloading. Offer a low-data option for the roughly 30 MiB audio library. |
| [Visual design and accessibility](../src/style.css) | 8.5/10 | Clear hierarchy, reduced motion and larger text. Check VoiceOver and the smallest phone with long activity titles. Reduce the amount of repeated help text. |
| [Code structure](../src/main.tsx) | 7.5/10 | Typed schedule logic and isolated storage functions are useful. Extract session commands and dialog routing from the main component. Keep the timing rules in one place. |
| [Release workflow and tests](../Makefile#L24) | 8.5/10 | The prebuild checks compatibility, and the deploy command tests browser upgrades before publishing. Retain the last shipped build in CI to exercise the exact prior bundle automatically. |

## What I would ship next

| Order | Change | Acceptance check |
| --- | --- | --- |
| 1 | Keep the chosen task through a sprint | “Write chapter four” stays visible in the banner, expanded view and reminder. Starting at 11:27 with a block ending at 11:30 ends at 11:30. A longer session remains an explicit choice. |
| 2 | Protect recurring commitments during replanning | Pin a Thursday walk, change work hours, generate a week and reload. The walk keeps its time, message, phone rule and ID. Overlaps are resolved before saving. |
| 3 | Make a disrupted day easy to restart | One action reschedules only unfinished flexible tasks. Show the first next step and one undo action. Keep completed work, fixed times and bedtime unchanged. |
| 4 | Measure the outcome quietly | Use already recorded checkmarks to count days with a walk and show logged screen time alongside them. No streaks, extra reminders or inferred exercise minutes. |

## Release safety and verification

The final run passed 29 unit tests and 62 browser tests. The 14 release checks are included in those 62. The local prebuild verified 36 static files and Vercel routes. Nothing was published.

The [storage tests](../tests/storage.test.ts) exercise a [saved v1 fixture](../tests/fixtures/daymark-v1.json), stale saves, quota failures, unknown data and recovery. The [browser checks](../tests/release.spec.ts) change a recurring walk and a date-specific breakfast, mark breakfast done, update the service worker at the same address, verify the new build identifier and compare the stored fields. I also ran those checks using the production bundle saved before this review.

The two automatic copies are local to the same storage area as the plan. They do not sync across devices and do not survive clearing that storage. Keep an exported file separately. See [release and recovery instructions](../README.md#keep-your-edits-through-releases).

Tests used desktop Chromium and iPhone-sized WebKit with synthetic data. No personal plans were inspected. Physical iPhone installation, lock-screen behavior, VoiceOver and change in actual phone use remain unverified. The [first review](review.md) records the original findings and first improvement pass.
