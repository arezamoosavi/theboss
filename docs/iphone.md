# Using Daymark on iPhone

## Install first

1. Open the stable Vercel production URL in Safari. From Share, choose **Add to Home Screen**. You may need to scroll or edit the list of actions.
2. Leave **Open as Web App** enabled if shown. Tap **Add**. Open Daymark from its icon and let the first page finish loading online. [Apple’s Home Screen instructions](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27) show the current menus.
3. Make the plan there. Safari and a Home Screen app may keep separate data. If you already made a plan in Safari, use **Settings → Back up** there and **Restore** in the installed app. Choose **On My iPhone** to keep the file local. The JSON is readable by anyone who can open the file.

## Keep edits after an update

Open the same Home Screen icon after a release. A weekly default belongs in **Routines**. Changes from Today or Week apply to one date. The laptop and phone each keep their own copy.

In Settings, **Before last update** holds the plan from when this installation first opened a new build. **Previous plan** holds the copy from before the last schedule edit or restore. Download the current plan first if you want to keep both. Confirming a restore replaces this device’s whole plan, settings and insights.

Keep a separate backup file before changing domains, clearing storage or deleting Daymark. Both automatic copies share this installation's storage. See [release and recovery instructions](../README.md#keep-your-edits-through-releases).

## Start a phone-free focus session

1. Tap the headphones and choose **Focus**. Keep **Stillwater** for soft keys, or tap **Daybreak** for felt piano or **Ember** for a warm beat. Focus remembers your choice on this iPhone. Start quietly with the pulse off.
2. During scheduled focus time, tap **Add sound** on Today, then **Start 25 min**. Daymark remembers the sound setting. For a different length, use the Focus tile under Quick start. Set your phone aside. The sound fades out with the sprint and your regular mixer timer stays saved.
3. If iOS offers media controls, try pausing and resuming without reopening Daymark. iOS can interrupt playback on lock or when switching apps. Reopen Daymark and tap the play icon if needed. The timer continues to follow the clock.
4. The planner saves first. Check **Settings** for offline readiness while about 30 MiB of audio downloads. To check offline access, try one music track and the shore recording in Airplane Mode. If a recording is missing, reconnect and tap **Retry audio** on Today. The three noise colors and Slow waves are generated on the phone.

Open **All music & sound settings** for the full library. For a soft cabin hum on its own, choose **Music → No music** and **Ambience → Airplane cabin**.

For a spatial mix, put on stereo headphones, tap **8D** and press Play. Start with **8D motion → Gentle** if you prefer less movement. If you have enabled mono sound for accessibility, you can still enjoy the music with **8D motion → Off**.

See the [sound settings and evidence](sound-research.md) for stereo tone options and a personal comparison with silence.

## Start with one reminder

Set one evening phone-free window under **Routines**, for example 21:00 to 07:00. Pick the days it starts. Add an evening block with a message such as “Charge the phone outside the bedroom. Read one page.” Edit any conflicting block that already has its own no-phone cue. Independent cues are combined.

Open the bell and turn on **Device notifications** if you want to try them. Allow the request and verify the test. iOS controls permission, sound, presentation and Focus settings. The app checks for changes when running and when it resumes. A prior notification can remain after a change while the app sleeps. Open Daymark for the authoritative current state. **Banner options → Hide banner and silence alerts** disables Daymark’s banner and running alerts. It cannot remove a Calendar import or Shortcuts automation.

## See reminders away from Daymark

**For a reminder at a specific time**, use **Bell → Export calendar reminders**. By default the file contains future walks, focus sprints, phone-free window starts and bedtime for today plus six days. Choose **Include all activities** for a fuller timeline. Concurrent starts share one alert. Times are exported as fixed instants, so export again after changing time zones if your local routine should stay the same.

- Use a separate, device-only calendar if one is available and the plan must stay local. Save the file locally and open it with an importer that supports iCalendar events and alarms. If iOS only previews it, Apple documents [importing an .ics attachment from Mail](https://support.apple.com/en-euro/guide/iphone/ipha0d932e96/ios). Mail and synced calendars can transmit plan details. Skip these options for a strictly on-device setup.
- After import, inspect one event for an **At time of event** alert. Try a short block a few minutes ahead with the screen locked. Check Calendar notification settings and any active Focus mode. Some calendar clients ignore imported alarms. With no suitable local importer, set a repeating Clock alarm for a key transition instead.
- For a glance at what comes next, touch and hold the Lock Screen, choose **Customize**, then add a [Calendar widget](https://support.apple.com/en-gb/118610). iOS decides which event appears. The widget shows upcoming calendar information and is separate from the live Daymark banner.
- Imported events are independent. If the schedule changes, clear the old **Daymark-only** events before importing another copy. Never clear a shared or unrelated calendar.

**For a reminder when opening a distracting app**, create a personal automation in Shortcuts. This works independently of Daymark and requires no calendar export.

1. Open **Shortcuts → Automation** and create a personal automation. Choose **App**, select just the apps you want to interrupt, then select **Is Opened**. Use **Run Immediately** if offered.
2. Add **Show Notification**. Write one action, such as “Put the phone down. Look at a tree for ten seconds.” Save it.
3. Open one selected app to test. Disable the automation in Shortcuts if it becomes background noise. Apple describes [app-open triggers](https://support.apple.com/en-ae/guide/shortcuts/apde31e9638b/ios) and the [notification action](https://support.apple.com/en-ph/guide/shortcuts/apd2175adcab/ios).

## Keep an eye on phone use

In Settings, open **Screen Time → App & Website Activity** and turn it on if needed. Use **See All App & Website Activity**, select **Day**, and check the intended device if multiple devices contribute to the report. Enter only the totals you care about in **Insights → Log time**. The app’s own visible-time estimate is separate. [Apple’s Screen Time guide](https://support.apple.com/en-euro/guide/iphone/iphbfa595995/ios) explains reports. For enforced limits, configure [Downtime or App Limits](https://support.apple.com/guide/iphone/set-schedules-with-screen-time-iphb0c7313c9/ios) in iOS.
