# Daymark · Code and product review

This is the first review. See the [second review and current module ratings](review-current.md) for the release checks and next priorities.

## Follow-up after implementation

The ratings below describe the original review. The [daytime](iphone.jpg) and [evening](evening.png) previews show the updated app.

- Changing a weekly routine now preserves past dates with checkmarks and their sleep hours. A failed restore leaves the planner intact and offers a retry. Previously overwritten history cannot be reconstructed from checkmark IDs alone.
- The banner, Today and Week follow the same current block. Quick sessions temporarily take priority, respect the hidden banner preference and show when the plan will resume. Tomorrow retains its date when expanded. An explicit activity can delay bedtime and its calendar alert.
- Scheduled focus has a one-tap 25-minute start. The mixer keeps three Focus choices close at hand and tucks advanced layers under **All music & sound settings**. A sprint leaves the normal timer saved.
- The planner installs before optional recordings. Settings reports offline readiness. Playback can continue with an available layer while a missing one waits for retry.

Verification covered 21 unit tests and 48 browser tests in Chromium and iPhone-sized WebKit. A separate offline check removed one recording, stopped the server and confirmed that retry restored the file and updated Settings after reconnection. Physical iPhone checks remain for VoiceOver, audio interruptions, screen locking and installed-app behavior.

## Original assessment

**Overall 7/10.** The current-activity banner is the strongest part of the app. A short action, finish time and phone-free cue answer the question a user opened it to ask. The main weakness is trust. Different screens can disagree about what to do now, and changing a future routine can change the past.

These are reviewer judgments after the startup and planner fixes, weighted toward the goal of deciding once and putting the phone away. They are based on code inspection, browser walkthroughs and automated tests. No physical iPhone or user study was involved.

| Area | Rating | Reason |
| --- | ---: | --- |
| Code quality | 7/10 | Typed schedule functions, validated backups and substantial browser tests. The rules for dates, sessions and reminders are spread across multiple components. |
| Visual design | 8.5/10 | The landscape, warm palette and type hierarchy make the main action easy to spot. Secondary screens use more space for instructions than for the schedule itself. |
| Interface | 7.5/10 | Clear labels, keyboard alternatives for dragging, larger text and reduced motion. The most useful shortcut sits below the initial phone viewport, and audio customization dominates the mixer. |
| User experience | 6.5/10 | Weekly defaults reduce decisions. Conflicting “Now” labels, a surprise date switch and disappearing checkmarks make the user double-check the app. |

## Fixed during review

- **Local startup.** The previous production preview occupied the development port. Make also treated the two words in `make local run` as independent recipes. [Makefile](../Makefile) now starts or recognizes one Daymark server. [Vite](../vite.config.ts) reserves 43169 for development and 49387 for preview, and retires the earlier preview worker on the development origin. Each port has its own saved data.
- **Planner crash.** In both browsers, clearing Read, Movie and Walk left an empty draft and crashed the app before the disabled preview button could help. [Planner](../src/planning.tsx) now generates blocks only in the preview step. A [browser regression test](../tests/daymark.spec.ts) clears all choices, selects Open time and previews the result.

## Improvement plan

### 1. Protect saved plans before expanding the feature set

| Priority and evidence | Change | Acceptance check |
| --- | --- | --- |
| **High · Past completions.** Mark yesterday’s Morning walk complete. Apply a repeating plan today without walks. Yesterday becomes Slow morning, unchecked. The previous completion ID remains in storage but no longer matches a block. [model.ts, lines 125 and 221–248](../src/model.ts#L221) | Keep a dated copy of completed blocks and their hours before changing a template. Apply the same rule to direct routine edits. If all past days need exact history, version routines by effective date. | Replan from today and tomorrow, then reload. Yesterday still has the same title, time and checkmark. The new routine applies on the chosen date. |
| **High · Restore confirmation.** With storage writes forced to fail, both browsers displayed “Backup restored” alongside a storage warning. Reload brought back the old plan. [device.ts, lines 38–46 and 94–97](../src/device.ts#L38) and [main.tsx, lines 508–511](../src/main.tsx#L508) | Validate and write the replacement before changing the displayed plan or closing Settings. On failure, keep the current plan and offer a retry. | A simulated quota failure produces one clear error, no success message and the same plan before and after reload. |

### 2. Make Today give one consistent instruction

| Priority and evidence | Change | Acceptance check |
| --- | --- | --- |
| **High · Current activity.** Start Read during a scheduled Focus sprint. The hero says Read while Full day still labels Focus as Now. The quick session also permanently re-enables a hidden banner. [main.tsx, lines 245–280 and 567](../src/main.tsx#L245) | Derive the banner, active row and next action from one effective timeline. Keep banner visibility as a separate user preference. Keep End session available even with the banner hidden. | Start, cancel and finish a session that crosses another block. At most one activity is current and the banner preference survives reload. |
| **High · Evening planning.** At 22:30 on Thursday the first row under Tomorrow was Friday walk. Selecting View full day changed it to Thursday walk, including the edit target. [main.tsx, lines 245–247](../src/main.tsx#L245) | Store the selected date independently of the expanded list. Show the date when viewing tomorrow. | Expand tomorrow, edit its first block and verify that today stays unchanged, including across a year boundary. |
| **Medium · Bedtime.** A custom 22:30–23:30 block remains current at 23:00, while the calendar export says Time for bed. [device.ts, lines 177–184](../src/device.ts#L177) | Define one rule for an explicit block crossing bedtime and apply it to the banner and calendar export. | Compare the banner and exported alarm at the same instant, including a midnight bedtime. |

### 3. Reduce phone interaction

- **Bring one action forward.** The Focus tile started at about 1,074 CSS pixels in the iPhone 14 browser profile. Put a contextual “Start 25 min” beside the current focus cue. Leave other activities and duration changes below it. On a walk, the existing instruction can stand on its own. [Today layout](../src/main.tsx#L267)
- **Simplify sound setup.** Keep preset, play, volume and timer visible. Put the remaining layers under Customize. Distinguish a custom moving mix from the 8D preset and preserve the chosen timer after a sprint. [Sound controls](../src/sound/player.tsx#L250) and [sprint settings](../src/sound/player.tsx#L86)
- **Check the result on an iPhone.** Aim for one tap from Today to start the suggested focus session, with no scrolling. Test larger text and VoiceOver. Announce the activity and No phone state together once per change, with no countdown announcements.

### 4. Make offline use and playback dependable

- Install the planner shell first. The [worker](../scripts/worker.js#L1) waits for about 25.6 MiB of optional recordings. Track readiness separately, reuse unchanged files individually and retry missing recordings. Verify an offline planner reload while one audio request stalls.
- Handle [audio layer errors](../src/sound/engine.ts#L198) independently. If music cannot load, continue available ambience and offer a retry on Today. Verify airplane mode with one missing file.
- Investigate intermittent WebKit resume behavior around [pause and context suspension](../src/sound/engine.ts#L228). One run remained paused after switching to Rest and resuming. Four isolated repeats and the final full run passed. Exercise rapid pause, preset change, lock, interruption and resume on a physical iPhone. The cause remains unconfirmed.

## Verification

The final run passed 17 unit tests and 32 browser tests across Chromium and iPhone WebKit emulation. The local prebuild verified 33 static files and Vercel routes. All three Make invocations were tested from a cold start and against an existing Daymark server. Development and preview also ran side by side. An unrelated listener on 43169 was left untouched. Browser migration checks retained a sample plan after the old preview worker retired. No deployment was performed.
