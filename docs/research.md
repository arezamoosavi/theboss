# Daymark · Research and design decisions

## What success looks like

Someone unlocks their phone on a work morning and opens Daymark. In a few seconds they can say what to do, when it ends and where to put the phone. They close the app. At night, changing tomorrow’s plan takes a few gestures. An imperfect Wednesday can stay imperfect without generating a backlog on Thursday.

The starting point is the routine described in the brief, including walks, café work, gym sessions, eating outside, reading, films, quiet reflection and bedtime. There was no verified personal reading list to draw from. The suggested hours, durations, weekday pattern and visual style are design decisions to try. The evidence below informs those choices. It does not establish that this app treats ADHD or that any particular schedule will suit everyone.

## 1. Decide once, then give a concrete cue

| Finding | Design response | What remains uncertain |
| --- | --- | --- |
| [Sheeran, Listrom and Gollwitzer’s review of 642 tests](https://doi.org/10.1080/10463283.2024.2334563) found stronger effects for contingent plans and rehearsed plans. | Put the time, activity and first physical action together. At the morning boundary, show “Put your phone down. Step outside for some fresh air.” The preview lets you see the sequence before accepting it. | A timed instruction alone does not ensure the activity happens. |
| A [systematic review of physical activity planning](https://pubmed.ncbi.nlm.nih.gov/35742582/) included 35 trials in its pooled analysis. It found a modest favorable effect with substantial variation between studies. | Put walks and outdoor meals in ordinary hours. Make the first step easy enough to try even on a low-energy day. | The research does not specify a universally effective walk duration. |
| A [meta-analysis of mental contrasting plus implementation intentions](https://pmc.ncbi.nlm.nih.gov/articles/PMC8149892/) found a small-to-medium pooled effect. | When a plan is likely to fail, edit the banner with a fallback. For a rainy morning, “If it’s pouring, stand by the open window for two minutes.” | Daymark supports personal fallback text. It does not reproduce the study interventions or sense weather. |
| The [one sec field study and experiment](https://pubmed.ncbi.nlm.nih.gov/36795756/) examined a deliberate interruption before opening a selected app. In the experiment an easy way to stop had the strongest effect. A message on its own had little effect. | Make the alternative physical and immediate. A short walk, one page, or a pause is already selected. Provide an optional Shortcuts recipe for the moment a distracting app opens. | A web app cannot intercept another app opening. A notification from Shortcuts is a cue, with less friction than the studied intervention. |
| In a [controlled attention task](https://pubmed.ncbi.nlm.nih.gov/26121498/), even unattended phone notifications disrupted performance. | Keep device alerts off initially. Use one replaceable notification tag while running, avoid ticking sounds, merge simultaneous calendar starts and offer a selective export. | Some people will prefer a single bedtime alarm to multiple daily prompts. |

**An example for tonight.** Pick the next morning’s walk and one focus block. Put shoes by the door. Edit the focus message to name the first action, such as “Open the draft. Write the first bad sentence.” Leave the rest of the starter schedule alone. If the morning slips, follow the current block. The day advances even when no checkmarks are entered.

## 2. Learn from existing products

[Structured](https://structured.app/) uses a visual timeline to put tasks in the context of a day. [Forest](https://forestapp.cc/) makes a bounded focus session tangible through nature imagery. The [one sec study](https://pmc.ncbi.nlm.nih.gov/articles/PMC9974409/) concentrates on the moment of opening a distracting app. The first two links describe product patterns and make no independent case for effectiveness.

Daymark takes a different part from each. The timeline shows a short sequence and reveals the full day on demand. A landscape serves as a stable backdrop for whatever is active. The action stays legible away from the busiest part of the picture. The compact banner follows the user through the rest of the app. There is no accumulating score, lost streak or virtual penalty for leaving the screen. The default action after reading the banner is to leave.

## 3. Typography, graphics and motion

[W3C’s cognitive accessibility guidance](https://www.w3.org/TR/coga-usable/) and its [focus patterns](https://www.w3.org/WAI/WCAG2/supplemental/objectives/o5-user-focus/) emphasize recognizable controls, limited distractions, clear steps and low memory demands. Daymark separates deciding from doing. A primary activity is large, the simultaneous phone-free rule is a labelled badge and the next few activities are secondary. The planner uses two short question groups followed by a preview. It keeps first-run setup optional.

### Type selection

A [reading study with 352 adults](https://blog.adobe.com/en/publish/2022/05/10/the-need-to-personalize-fonts-for-each-individual-reader) found individual differences in reading performance across fonts. Participants’ preferred typeface did not reliably predict their fastest one. See the [full paper](https://jeffhuang.com/papers/Readability_TOCHI22.pdf). Those results concern reading text in a general adult sample. They cannot identify a best ADHD typeface or the fastest face for a timer.

| Candidate | Reason to use it | Decision |
| --- | --- | --- |
| DM Sans Variable | Clear, open shapes at short-label sizes, a friendly heavy heading and multiple weights in one family | Default. Bundled locally with its license, so a return visit works offline. |
| iOS system type | Familiar letterforms, native language fallback and no additional font download | User-selectable in Settings. |
| A display serif or condensed face | Can make editorial text distinctive, at the cost of another visual hierarchy and more variable heading lengths | Keep the daily view in one family and test preference before expanding options. |

The controls and message use regular sentence case. Only the short status marker uses spaced capitals. Tabular numerals keep times aligned. A larger-text preference increases the base size by 18 percent, and the viewport permits browser zoom. Check the user’s actual device at their preferred size. A scan cannot tell whether a cue is readable in sun glare.

### Illustration and interaction

The image direction is a textured outdoor print. A single figure faces the lake, leaving the opposite side relatively quiet for text. A separate mobile crop puts the message below the scene. The quick sessions use distinct silhouettes, colors and words. No color carries a critical meaning alone. The illustration stays static, while the progress bar and short transitions show changes. The system’s reduced-motion preference suppresses CSS animations and transitions. [W3C’s reduced-motion technique](https://www.w3.org/WAI/WCAG22/Techniques/css/C39) explains the rationale.

For small text, aim for a contrast ratio of at least 4.5 to 1 and for large text at least 3 to 1 under [WCAG contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum). Review image-backed text manually. Give frequent controls room for a thumb. [WCAG target-size guidance](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) defines a 24 CSS pixel minimum with exceptions. Most primary controls here are around 44 pixels tall. Every draggable block also offers up and down buttons, following [W3C’s guidance on alternatives to dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements).

## 4. Scheduling and privacy architecture

The decision engine runs entirely on the device. A repeatable set of rules is a good fit for a short questionnaire. It needs no cloud inference, account, API key, location, calendar permission or personal history. It cannot infer an existing appointment or automatically correct a clash with an external calendar.

1. Six binary preferences and leisure choices generate a Monday-first template. A 07:00–23:00 reference day stretches to the selected waking hours in roughly five-minute increments. Leisure choices rotate by weekday. Preview the actual times before applying. Short waking days can compress meal and activity lengths.
2. A date-specific plan takes precedence over the weekday template. Regeneration explicitly lists the seven affected dates. Starting tomorrow preserves today. Reordering retains activity lengths and the gaps between consecutive positions. New or edited blocks replace only overlapping time.
3. At each check, resolve an unexpired quick session first, then an unfinished scheduled block, then an appropriate gap or bedtime. Intervals include their start and exclude their end. The phone-free flag is active if either the activity or any enabled window requires it. A Monday evening window ending on Tuesday morning checks Monday’s selection.
4. Calculate status from local dates and the current clock. An active session stores an absolute end time. The app checks every five seconds while running and immediately on visibility and page restoration. Missed intervals do not generate a backlog of alerts. The device clock determines how ambiguous or skipped local wall times are interpreted.
5. The schedule and usage entries are small enough for a single versioned JSON record. Incoming backups are schema-checked, including time ordering and non-overlap. A failed read prevents automatically overwriting the old record. The app reports storage errors. The service worker separately caches the built static assets and updates using a build-specific cache name.

[WebKit’s storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/) and [MDN’s storage overview](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria) explain that browser data can be evicted. The app requests persistent storage when a week is accepted. Granting it is a browser decision. Back up before changing origins, deleting the app or clearing site data. A backup or calendar export is plain text outside Daymark’s control. The hosting provider still receives ordinary requests for static assets.

## 5. iPhone capability decisions

| Goal | Practical implementation | Constraint and evidence |
| --- | --- | --- |
| See the current state | Full or compact live banner in Daymark. Tap the expand icon for a quiet single-activity view. | iOS controls other apps and the Lock Screen. Even native [Live Activities](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities) have a standard eight-hour active limit and can be dismissed. |
| Get an alert while running | An explicit switch requests permission, then sends a test through the service worker. | [WebKit’s Home Screen guidance](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) describes the iOS 16.4+ installation and user gesture requirements. [Notification persistence](https://developer.mozilla.org/en-US/docs/Web/API/Notification/requireInteraction) has limited browser support. |
| Get a timed reminder after closing | Export a week of iCalendar events with display alarms and import them into an appropriate calendar. Use a single repeating Clock alarm for an important fixed cue. | A service worker is event-driven and may stop. The [Notification Triggers proposal](https://developer.chrome.com/docs/web-platform/notification-triggers) was discontinued. Imported [iCalendar events](https://www.rfc-editor.org/rfc/rfc5545) are a snapshot. Calendar client alarm support, Focus settings and account sync matter. |
| Intervene on a distracting app open | Use a separate [Shortcuts app trigger](https://support.apple.com/en-ae/guide/shortcuts/apde31e9638b/ios). | Requires deliberate setup per selected app. It does not expose a stream of unlock events to Daymark. |
| Measure usage | Estimate visible time in Daymark, sample while visible and allow manual entries for phone and app minutes. | [Apple Device Activity](https://developer.apple.com/documentation/deviceactivity) is native. Distribution of a Screen Time integration requires the appropriate [Family Controls entitlement](https://developer.apple.com/documentation/FamilyControls/requesting-the-family-controls-entitlement) and user authorization. |

**Why the app has no push server.** [Web Push](https://webkit.org/blog/12945/meet-web-push/) involves a subscription and an external sender. A static Vercel deployment can serve the app without retaining a schedule. An external push scheduler would introduce a separate service and additional data handling. For a future iPhone version requiring precise on-device alarms, prioritize [native local notifications](https://developer.apple.com/documentation/usernotifications/scheduling-a-notification-locally-from-your-app), then consider a widget and a time-limited Live Activity for an active sprint. Investigate entitlement eligibility before committing to automatic app usage reports.

## 6. Evaluate it without adding more checking

For a personal trial, look back at the previous week in Screen Time once. Use Daymark for the next seven days. Pick one high-friction moment, such as sitting down to work or getting into bed. Start with one cue and keep it stable. At the end of the week, compare like weekdays and note unusual travel, illness or work demands.

| Question | Low-effort check | Adjustment to try |
| --- | --- | --- |
| Can I act after one glance? | Open Today once and say the next physical action aloud. | Shorten the message to one verb and one object. |
| Am I actually outside more? | Count days with a real outdoor break. Scheduled walks alone are insufficient evidence. | Move the first walk next to a reliable anchor, such as breakfast. |
| Did I reach for the phone less? | Compare Screen Time, pickups and the most distracting app if those reports are enabled. | Try one selected-app Shortcuts cue. Remove it if it becomes noise. |
| Is the planner becoming its own distraction? | Check time in Daymark once at week’s end. | Repeat a good-enough week and edit only exceptions. |
| Does bedtime work with the phone locked? | Test one real calendar event and a device alarm. | Keep the reliable cue and remove duplicate alerts. |

These observations can help refine a routine. A single before-and-after week cannot establish causation. The design works best when using the planner becomes a small part of the day.
