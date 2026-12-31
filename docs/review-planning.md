# Daymark planning and iPhone review

**8.5/10 for a personal, single-device planner.** Today gives one instruction and a clear way to start. The most useful improvement is that the size of the decision now matches the situation. A single choice takes at most two questions, Easy Mode simplifies today, and the weekly planner handles recurring commitments. This score reflects usability, code quality and testing. It does not measure changes in phone use or exercise.

## How well it meets the goals

| Goal | Rating | What I checked |
| --- | ---: | --- |
| Make a decision quickly | 9/10 | [Help me decide](../src/decide.tsx) accepts personal choices, upcoming tasks and saved activities. Comparing home and café asks about location. Comparing dinner, a run and a film asks what would help. Unrecognized options get questions about urgency and ease. There is a shortcut straight to a recommendation. |
| Keep the rest of the day manageable | 9/10 | [Easy Mode](../src/mentor.ts) keeps chosen commitments, pins and running timers. The preview updates as time passes. It uses short gaps, skips categories already completed and can leave the rest of today open. |
| Build a realistic week | 8.5/10 | [Weekly scheduling](../src/week-plan.ts) supports chosen weekdays, lengths, exact or suggested times, per-day changes, location and instructions, multiple library picks and independent phone windows. Fixed starts are reserved before alternatives are offered. |
| Stay off the phone | 8/10 | The banner shows a live countdown with a separate activity clock. The [companion](../src/lockscreen/Daymark.js) schedules local alerts. A copied schedule needs refreshing, and the user still controls whether to put the phone away. |
| Understand progress | 7.5/10 | [Insights](../src/insights.ts) distinguishes finished timers, checked activities and reported time outdoors. A completed walk can earn credit without changing the saved agenda. Screen Time totals and per-app entries still require manual entry. |

## Findings addressed

- **Schedule accuracy.** An inherited meal location could override a shared change. A café title could stay visible after switching to home. Fixed activities could receive conflicting alternative times. The [week tests](../tests/week-improvements.test.ts) exercise all three and cover overnight windows and temporary timers.
- **Trust in the next action.** A completed Easy Mode row could look unchecked. A long source activity could reserve more time than its running timer. The [mentor tests](../tests/mentor-improvements.test.ts) and [browser checks](../tests/easy.spec.ts) cover these cases, including reloading.
- **Phone rules.** A timer could shorten an activity’s visible phone deadline or lose seconds through rounding. An already phone-free activity could hide a new window start from running notifications. The [companion tests](../tests/lockscreen.test.ts) exercise the exact copied script in a simulated host. The [browser checks](../tests/lockscreen.spec.ts) cover the visible timer, opt-in and alert handoff.
- **Maintainability.** Calendar and iPhone file exports use a [shared reminder schedule](../src/reminders.ts). The decision rules are [pure functions](../src/decide-options.ts) that can be tested independently of React. Framework dependencies are packaged separately from changing app code and included in the offline cache.

## Where the remaining friction is

1. **Check a physical iPhone first.** Follow the [setup guide](iphone.md#schedule-iphone-alerts). Try a task and a phone window that start together, reschedule one, then lock the phone. Check that the old alert is gone, the new one arrives once, and the rectangular widget’s time matches Today. Try again under Focus. Browser emulation cannot verify iOS delivery or widget refresh.
2. **Reduce the cost of schedule changes.** Scriptable uses a local copy. Edits and Easy Mode switches require resending it. The bell records file creation, so a failed import can leave the phone behind. A native iOS companion that owns the schedule and reschedules on each edit would remove this handoff. [Apple’s Device Activity framework](https://developer.apple.com/documentation/deviceactivity) and [Family Controls entitlement](https://developer.apple.com/documentation/familycontrols/requesting-the-family-controls-entitlement) would also be relevant to consent-based app usage reports.
3. **Keep the wizard honest.** Local rules handle familiar English choices. They cannot know travel time, opening hours, or what a personal phrase means. A useful next test is whether people accept the first suggestion or often ask for another. If travel time is the problem, add an optional travel allowance for outings without adding questions to every decision.

## Verification

The local release build passed 102 unit tests and verified 41 packaged files and their routes. All 140 browser checks passed across Chromium and iPhone-sized WebKit, including offline use and upgrades. The Scriptable tests use a simulated iOS host. No physical iPhone delivery test or production deployment was performed.

[Earlier implementation review](review-current.md)
