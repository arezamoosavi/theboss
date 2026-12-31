# Daymark

A private, iPhone-first daily planner. Open it to see one action, a time range and a phone-free cue. Put the phone down as soon as you know what comes next.

**Today** shows the live instruction, time left and next commitment. The bar under **Up next** runs from waking to bedtime. The orange dot marks the current time. **Done** checks off the activity in front of you. Focus blocks have a one-tap sprint instead.

[Research and design decisions](docs/research.md) · [Sound research and credits](docs/sound-research.md) · [iPhone setup and reminders](docs/iphone.md) · [Review and improvement plan](docs/review-planning.md)

## iPhone alerts and countdown

Open **Bell → iPhone alerts**. Choose tasks, phone-free windows or both. Follow **Set up on iPhone** to install or update the [Scriptable companion](docs/iphone.md#schedule-iphone-alerts), then import the file and allow notifications. The app ships with alerts off. The companion schedules local notifications for today and the next six dates, up to 60 at once. Resend after edits or a time zone change. Refresh at least weekly.

**Today** shows a countdown beside **No phone**. Toggle it under **Bell → Phone-free countdown**. To see it while locked, enable **Lock Screen countdown** in the [widget setup](docs/iphone.md#show-the-current-activity-on-your-lock-screen) and resend the plan. The widget uses the same file as alerts. If you have an older Daymark script, replace its code once. iOS controls widget refresh timing.

The orange dot on the bell reminds you to refresh a changed or expired file. Creating a file is separate from importing it. During playback, **Live activity in audio controls** can also show the current task on supported displays. This preference starts off and stays on this device.

[Read the companion code](src/lockscreen/Daymark.js)

## Start locally

Use Node.js 22.12 or newer and npm. The app has no API keys, database or account setup.

```sh
npm ci
make local
```

Open [Daymark on port 43169](http://127.0.0.1:43169/). `make local`, `make run` and `make local run` build and serve the same verified static package used by `make deploy`, including offline updates. Run the command again after a source change to rebuild. A running Daymark preview will pick up the replacement files. If a different app owns the port, startup fails and leaves that app alone. A first run installs the locked dependencies if `node_modules` is missing.

For live source editing, run `npm run dev` on [port 45819](http://127.0.0.1:45819/). This development server disables the offline worker. `npm run preview` serves the last local `dist` build on [port 49387](http://127.0.0.1:49387/).

Localhost and Vercel each keep their own saved plan, including activities, settings and completed tasks. Compare **Build** at the bottom of **Settings** to check the app version. To copy a plan between addresses, use **Settings → Back up** at the original address and **Restore** at the new one. Save a backup there first if you already have edits.

## Publish to Vercel

Install the test browsers once with `npx playwright install chromium webkit` on a fresh machine. From the repository root, run the following when you want to publish.

```sh
make deploy
```

`make deploy` runs `make build` first. It checks compatibility with saved plans, builds the app locally, stages static files and routes under `artifacts/vercel-app/.vercel/output`, and verifies the staged files against `dist`. It then runs `npm run test:release` in Chromium and iPhone-sized WebKit. Run those two steps separately to test without publishing.

On the first deployment, choose the intended Vercel account and project when prompted. Rebuilds preserve that link. The CLI uploads the [prebuilt output](https://vercel.com/docs/cli/deploy#prebuilt) to production. The command then checks that [theboss-xi.vercel.app](https://theboss-xi.vercel.app/) points to this deployment and compares the [uploaded files](https://vercel.com/docs/rest-api/deployments/list-deployment-files) against the local package. A verification failure after upload means the deployment may already be live. For a different project, override the expected hostname with `make deploy PRODUCTION_DOMAIN=example.vercel.app`.

Use the same production address and Home Screen icon each time. **The first time you upgrade from the older cache**, open Daymark online, give it a few seconds to download the update, then reload or reopen the installed app once. Keep your site data. After this upgrade, Daymark checks for updates on return, reconnection and every five minutes while visible. Automatic reload waits for you to finish editing and stop any timer or audio. A normal online reload fetches current HTML. Offline launches use the last fully downloaded app.

### Optional production secrets

If you want to add a secret before the first deployment, run `make build` and then `vercel link --cwd artifacts/vercel-app` once. For a linked project, run `make add-vercel-secret` and enter the name and value at the prompts. The value is hidden and sent to the CLI over standard input. To deliberately replace an existing value, run `make add-vercel-secret OVERWRITE=1`. See [Vercel environment variables](https://vercel.com/docs/cli/env).

Daymark runs entirely in the browser and needs no secrets. This command stores a secret in Vercel production for future server-side use. Local builds do not pull it. Keep private values out of [Vite’s public `VITE_` variables](https://vite.dev/guide/env-and-mode) and static files.

## Keep your edits through releases

Edit **Routines** for a weekly default. Editing a block in **Today** or **Week** changes one date by default. A new build reads the saved schedule at the same address. It only creates starter tasks for a fresh installation. **Use this plan** deliberately rebuilds flexible time. **Keep my edits** starts on and remembers skipped activities. Review the preview before switching it off. A fresh plan can bring back deleted defaults and replace unpinned, unfinished edits in scope.

- **Before last update** in Settings holds a local copy taken on the first launch of a new production build with existing data. It stays fixed until a different build opens on that device.
- **Previous plan** holds a separate copy from before the last schedule change or restore. Checkmarks, volume changes and view-time updates alone do not rotate it.
- **Earlier plans** offers older checkpoints when available. Daymark keeps up to five recent versions within a local size limit, including the previous plan.
- Choose a copy or import a backup, then choose **What to restore**. You can bring back the activity library, today, one repeating weekday or the schedule from today onward. These options preserve checkmarks, Insights, device settings and music. **Everything** replaces the local plan, saved activities, settings and Insights and switches device alerts off.
- If the saved format cannot be opened, the recovery screen lets you download the original records and review any readable local copy. Save the original first.

The laptop and phone have separate plans. [Browser storage follows the origin](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage), including the protocol, host and port. Keep using the same installed app or browser profile. Clearing site data, deleting an installation or [storage eviction](https://webkit.org/blog/14403/updates-to-storage-policy/) can remove all local copies. Use **Settings → Back up** for an independent file. When transferring to another device, select the part to replace under **What to restore**.

The release check uses isolated profiles, a fixed legacy plan and a simulated prior worker. To test against an actual previous release, set `DAYMARK_PREVIOUS_BUILD` to an absolute path to the earlier static build with its own `index.html`, assets and `sw.js` before running `npm run test:release`. Keep that directory outside `dist` and the deployment stage. A future schema change needs an explicit migration in [compat.ts](src/compat.ts) and tests using the existing fixture.

## Make the first plan

1. **Today** has an editable starter day. Use **Plan my week** to choose waking hours, set recurring activities, add activities from the library and schedule phone-free windows. Preview each day, then choose whether to repeat the routine or use it for seven days.
2. **Week** changes a single date. Drag the handles or open a block and use the move arrows. A block keeps its duration when moved. Saving an overlapping block replaces only the time it covers. **Use routine** removes the date-specific plan, including its pins, after confirmation.
3. **Routines** changes the recurring schedule for a weekday. Add phone-free windows on any combination of weekdays. A window that crosses midnight belongs to the day it starts. The block’s own no-phone option also works independently.
4. **Quick start** temporarily takes priority over flexible activities. An upcoming pin shortens the timer, including across midnight. A new pin during a sprint also shortens its sound. Removing the pin afterwards leaves the shorter deadline in place.
5. The **bell** controls the live banner, optional notifications and calendar export. The **gear** opens text preferences and JSON backup or restore. **Insights** estimates visible time in Daymark and accepts Screen Time entries by hand.

Past dates with checkmarks keep their blocks and sleep hours when you change the routine. An explicit block that runs past bedtime delays the bedtime cue and exported alarm until the block ends. The evening landscape appears from 20:00 until your planned wake time.

The initial plan assumes 07:00–23:00, daytime work on weekdays and a Monday-first week. These are editable examples. All times follow the device clock. Activities stay within a calendar day. The planner supports at least five waking hours with bedtime up to midnight. Overnight phone-free windows and short sessions can cross midnight.

## Customize the week

In **Plan my week**, open an activity to choose days, duration and an optional exact start. Use **Different settings by day** for exceptions. Choose Home or Café for focus sessions and give each session a task. Choose where to eat and add a cue for lunch. Daymark suggests start times around commitments and leaves the rest of the day open.

On the next screen, choose **Add from activity library** or **Add phone-free time** as often as you need. The preview shows the activities and windows before anything is saved. It lists activities that cannot fit at full length and suggests another start when possible. Go back to change the timing or choose **Skip these occurrences**. Windows follow the same weekly or seven-day scope as the plan when you edit them in the planner.

Open the **Activity library** from **Today → Quick start**, **Week**, **Routines** or **Add block**. Pick an activity, check which flexible time it will replace, then edit its time, title, banner message and phone rule.

- **Once** adds the activity to a date.
- **Weekly** repeats on selected weekdays or every day. Turn on **Include customized dates** to add it to dates that already have separate plans.
- **Monthly** repeats from the first date. An activity set for the 31st runs on the last day of shorter months, then returns to the 31st. Future pins and checkmarks take priority. End a series under **Routines → Monthly routines**.

## Remove tasks or start over

- **One activity** — Open a block and tap **Delete**. Choose one date, the rest of this week or all matching occurrences from that day forward. In **Routines**, the first option changes one repeating weekday and the last two start today. Removing matching occurrences skips pinned and completed activities.
- **Several tasks** — Tap **Select** in **Today**, **Week** or **Routines**. Check tasks or use **Select all** for the displayed day. Switch days to add to your selection. **Review removal** shows everything you picked, including any pinned or completed tasks. Confirm to remove those dates only, or those repeating weekdays if you started in **Routines**. Customized dates keep their own plans when the weekly routine changes.
- **All schedules** — In **Settings** or **Routines**, choose **Clear all schedules**. This clears weekly tasks, monthly repeats and custom dates, including past dates and pinned tasks. You can also clear phone-free windows. Your activity library, preferences and completion stats stay on this device.

Each confirmation saves one recovery copy. To undo the entire change, open **Settings → Previous plan → Use previous copy** before your next schedule edit and confirm the restore.

## Save your own activities

Open **Activity library → New activity**. Choose a name, category, activity type, time, duration, optional banner message and phone rule. Tap **Save to library**. You can also open a block and tap **Save a copy to library** to reuse its details. Saving a copy leaves the block, pin and repeat schedule alone.

Your saved activities appear above the suggestions. Tap one to schedule it once, weekly or monthly. Use the pencil to edit or remove it. Changes affect future uses of that template. Existing calendar entries stay in place.

Saved activities are local to the device and included in **Settings → Back up**. To transfer just those activities, import the file and choose **Activity library only**. This replaces the destination’s saved activities and preserves its schedule.

## Make one decision

On **Today**, tap **Help me decide**. Type options or pick from the agenda, personal library and suggestions. Choose a time limit if you have one. Tap **Continue** to answer up to two questions or **Pick for me** to go straight to one recommendation. **Try another** keeps the shortlist.

The wizard uses local rules. It recognizes common English descriptions and asks about urgency and ease when it cannot identify the choices. **Start** begins a short timer of up to 25 minutes. **Done** records the chosen activity in Insights. **End session** returns to the original agenda without a checkmark. During a pinned commitment, running timer or sleep hours you can still decide for later.

## Take an easy day

Tap **Easy mode** under the Today banner. Choose which commitments to keep, then pick your energy level and what would make today feel worthwhile. **Decide for me** skips the last two questions. Daymark suggests up to three short actions, even when your original day is empty. Preview the result, make it easier, or leave the gaps open.

**Use this plan** shows the lighter day. Pins, a running timer, phone-free windows and bedtime still apply. New calendar and widget exports use the lighter schedule. Resend the widget plan to update an existing Lock Screen copy.

**Exit easy mode** restores the original view. Your completed activities and finished timers still count. Easy Mode stays on this device through reloads and ends at local midnight. In **Week**, use **Edit full day** to see your original schedule.

## Protect commitments

Open a block and turn on **Pin this time**. Use **Routines** for a weekly commitment or **Week** for one date. Pinning protects its time, title, banner message and phone rule. Dragging stops at pins. Unpin a conflicting block before scheduling over it. You can still edit a pin directly.

The week preview shows pins and checkmarks. Completed blocks remain on their original date. A date-specific pin or completion takes priority over a conflicting recurring pin on that date. The repeating pin still applies in other weeks. Use **Settings → Previous plan** before the next schedule edit to recover a whole plan.

If you still have an earlier rescue on the current date, **Undo rescue** remains available while that rescue can be reversed.

## Read the last seven days

**Insights** shows walks, days with a walk, reading, focus and phone-free blocks from your checkmarks. A phone-free block means a rule covered the whole activity when you checked it off. Daymark cannot verify actual phone use. Changing phone rules or activity types afterwards leaves the count alone. Existing checkmarks use the last known schedule when they first migrate. Timers that reach the end count separately. Ending a sprint early does not count it.

Use **Log time** to enter outdoor minutes, screen time or both. Blank days stay unknown. Screen time compares the two most recent logged days. App entries together must fit within that day’s total. Recent app names are available when you log another day. App trends compare the days you recorded for each app, including entries of zero minutes. Daymark does not collect location or read app usage.

## Start a sound session

During a scheduled focus block, the banner offers up to 25 minutes. Starting at 11:27 with a block ending at 11:30 keeps your title and cue until exactly 11:30. Use the headphones and track name next to **Start** to include your mix. The sprint and its audio share a deadline. Use **Quick start → Focus** to explicitly run a different duration.

The banner shows the original mountain landscape throughout the day and switches to the night illustration at wind-down. Tap **Expand banner** to view the activity full screen on desktop or iPhone. The bar shows how much of the current activity has elapsed. The light effect respects reduced motion. In **Sounds**, **Morning light**, **Afternoon shore**, **Last light** and **Night rain** are optional mixes for the current activity. Stop a scene to return to your saved mix.

Tap the headphones, choose **Focus**, **8D**, **Rest** or **Active**, then press Play. For a one-tap routine, enable **Play with quick focus sprints**. Your next quick focus session starts your chosen mix and fades it out at the end. Use the pause button in the header or expanded view to avoid opening the mixer again.

**Focus** starts with **Stillwater** for soft keys. Tap **Daybreak** for felt piano or **Ember** for a warmer beat. Switching tracks keeps your timer and background sound in place. Daymark remembers your last choice from these three on this device.

With stereo headphones, **8D** starts Night Train with a quiet wave layer and one orbit every 15 seconds. For less movement, choose **Glass Tide** and **8D motion → Gentle**. You can apply motion to any music or ambience and turn it off without changing the track.

Open **All music & sound settings** for the full library, separate music and ambience levels, 8D motion and pulse controls. To hear only waves, airplane cabin, beach footsteps, rain or colored noise, set **Music → No music**. Optional volume pulses and binaural tones are off by default. Stereo headphones are required for the binaural effect. [Sound research](docs/sound-research.md) explains the evidence, sources and a simple way to compare settings.

The production app saves the planner first, then downloads about 30 MiB of recordings. Check **Settings** for offline readiness. Unchanged recordings are reused across updates. If one layer is unavailable, the others keep playing. Tap **Retry audio** on Today after reconnecting. Browser storage can be evicted. Audio on the Lock Screen depends on iOS and can be interrupted.

## Privacy and alerts

Daymark saves the core plan in `daymark-v2` and optional week preferences, monthly routines and skipped activities in `daymark-routines`. Personal activities live in `daymark-library`. New weekly preferences and one-week phone-free windows live in `daymark-planner`. A JSON backup includes the full plan. A compatible `daymark-v1` copy lets older builds open the plan. Returning from an older build keeps edits and deletions, matching newer fields such as pins to surviving activity IDs. Older clients cannot enforce rules they predate. Device-only permission to show a title in audio controls stays out of backup files. The service worker caches static files, including the illustrations and DM Sans. The app sends no schedule or screen-time fields to a backend. As with other hosted pages, requests for static files reach the host. A browser can clear its site data. Use a private backup location.

The banner stays inside the app. A PWA cannot pin it over other apps, block apps, detect every unlock, or query iPhone Screen Time. The web app’s running notifications can pause when iOS suspends it. Scriptable can schedule local alerts independently. Its settings and the countdown preference stay outside plan backups. Calendar export creates a separate copy that can sync according to the calendar account. [The iPhone guide](docs/iphone.md) explains the choices.

## Verification

```sh
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

Tests cover schedules, overnight windows, daylight-saving boundaries, quick sessions, backup validation, calendar alarms, planning, reordering, accessibility scans and offline loads with the origin shut down. Audio tests check decoding, signal output, left and right tone frequencies, pause, timers and media actions. Browser tests use local ports 43871 through 43875. Run with the Europe/Amsterdam time zone to exercise European DST transitions in the model tests. WebKit emulation covers layout and interactions. Test installation, audio when locked, notification permissions, calendar imports and Focus behavior on a physical iPhone after publishing.

## Code map

- [Week planning](src/week-plan.ts), [Easy Mode suggestions](src/mentor.ts) and [decision questions](src/decide-options.ts)

- [Scheduling and data validation](src/model.ts), [rescue](src/rescue.ts) and [weekly summary](src/insights.ts)
- [Weekly preferences](src/preferences.tsx), [activity library](src/library.tsx), [personal activity editor](src/idea-editor.tsx), [activity ideas](src/ideas.ts) and [recurrence and deletion](src/recurrence.ts)
- [Plan compatibility and recovery](src/storage.ts) and [device state and timer updates](src/device.ts) and [shared reminder schedule](src/reminders.ts)
- [Today](src/today.tsx), [navigation](src/main.tsx), [dialogs](src/dialogs.tsx), [commands](src/commands.ts), [planning](src/planning.tsx), [settings and insights](src/options.tsx)
- [Lock Screen setup](src/lockscreen/WidgetSetup.tsx), [schedule export](src/lockscreen/schedule.ts) and [Scriptable widget](src/lockscreen/Daymark.js)
- [Sound presets](src/sound/catalog.ts), [mixer](src/sound/player.tsx), [spatial motion](src/sound/spatial.ts) and [Web Audio engine](src/sound/engine.ts)
- [Offline build](scripts/offline.mjs) and [worker](scripts/worker.js)
- [Web app manifest](public/manifest.webmanifest) and [Vercel configuration](vercel.json)
