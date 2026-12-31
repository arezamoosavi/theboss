# Using Daymark on iPhone

## Install first

1. Open the stable Vercel production URL in Safari. From Share, choose **Add to Home Screen**. You may need to scroll or edit the list of actions.
2. Leave **Open as Web App** enabled if shown. Tap **Add**. Open Daymark from its icon and let the first page finish loading online. [Apple’s Home Screen instructions](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27) show the current menus.
3. Make the plan there. Safari and a Home Screen app may keep separate data. If you already made a plan in Safari, use **Settings → Back up** there and **Restore** in the installed app. Choose **On My iPhone** to keep the file local. The JSON is readable by anyone who can open the file.

## Schedule iPhone alerts

The [Scriptable companion](../src/lockscreen/Daymark.js) schedules [local notifications](https://scriptable.app/docs/reference/notification/) on the iPhone. They can arrive while Daymark is closed or the phone has no internet. The Lock Screen widget is optional. Phone-free time is a reminder to put the phone away. It does not disable apps or change connectivity.

1. In Daymark, tap **Bell → iPhone alerts**. Select **Tasks and phone-free windows**, **Phone-free windows only** or **Tasks only**. Check **Coming up**. Completed and past starts are skipped. Touching phone windows stay together and simultaneous starts share an alert.
2. Open **Set up on iPhone**. Install [Scriptable](https://apps.apple.com/app/scriptable/id1405459188), tap **Copy widget code**, then create or update a script called **Daymark**. Enable **File URLs** in the script’s share sheet inputs if you plan to use Share.
3. Tap **Share iPhone plan → Run Script → Daymark**. Alternatively, tap **Save iPhone file**, save to **On My iPhone**, run Daymark inside Scriptable and choose the file. The same file updates both the widget and the reminders. It contains readable activity titles and times. Only send it to the intended destination.
4. Confirm **Use this plan**, allow notifications for Scriptable and check the number scheduled. Titles may be visible on a locked phone. Try one task a few minutes ahead with the screen locked. If there is no confirmation, check **Settings → Notifications → Scriptable** and Focus settings. Run Daymark in the Scriptable app and choose **Schedule next alerts** or import the file there.
5. The file covers today and six more local dates. The script queues up to 60 starts, allowing room for other pending Scriptable notifications within that budget. If the file contains more, choose **Schedule next alerts** again before the displayed cutoff as space opens up.

**Keep it in sync.** Resend after changes, entering or leaving Easy Mode, changing time zones and at least once a week. New imports replace Daymark’s pending reminders. Scriptable has no access to the planner’s live state. Turn **Device notifications** off and avoid importing duplicate calendar alarms if you only want Scriptable reminders.

**Stop alerts.** Run Daymark in Scriptable and choose **Stop Daymark alerts** to keep the widget. Choosing **Off** in Daymark takes effect on the phone when you import the updated file. **Remove plan** clears the local copy and cancels pending Daymark alerts.

## See the phone-free countdown

**Bell → Phone-free countdown** controls the timer on Today and in the expanded banner. The activity clock still shows the task’s own duration. A sprint can finish before a phone-free rule ends.

For the Lock Screen, enable **Lock Screen countdown** before sending your file. The rectangular widget uses a [timer](https://scriptable.app/docs/reference/widgetdate/#applytimerstyle) in place of its personal cue when the phone rule is active. Always check the written end time. If iOS delays refreshing the widget, a timer can continue past zero. The inline widget shows text only.

## Show the current activity on your Lock Screen

Daymark stays in the installed web app. [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) runs a small [widget script](../src/lockscreen/Daymark.js) on your iPhone. The rectangular version shows the current title, **No phone** when active, the end time and an optional cue. Open **Bell → Lock Screen widget** to preview it. The actual Lock Screen uses the iPhone’s widget styling.

If Daymark is already installed in Scriptable, **replace the contents of the existing Daymark script once** using the new **Copy widget code**. Send a fresh plan afterwards. When a phone-free window ends before or after your task, the updated rectangular widget uses its third line for the separate deadline.

### Set up once

1. Install Scriptable. In Daymark, open **Bell → Lock Screen widget → Set up on iPhone**. Tap **Copy widget code**. This copies only the program. Your plan stays in Daymark at this step.
2. Open Scriptable, create a script with **+**, paste, name it **Daymark** and save. For direct sharing, enable **File URLs** under the script’s [share sheet inputs](https://scriptable.app/docs/reference/args/). You can skip this if you use Files.
3. Return to Daymark. Decide whether to turn on **Include banner messages**. Anything shown on the widget can be read by someone looking at your locked phone.
4. Tap **Share widget plan**. In the share sheet, choose Scriptable’s **Run Script** action, select **Daymark**, then confirm **Use this plan**. If the action is missing, use **Save widget file**, save **Daymark-widget.txt** to **On My iPhone**, run Daymark in Scriptable and choose the file. The script keeps a local copy. You can delete the transfer file after importing.
5. Touch and hold the Lock Screen, tap **Customize**, choose the Lock Screen and tap the space below the clock. Add the rectangular **Scriptable** widget. Tap the widget, choose **Daymark**, then finish with **Done**. See [Apple’s widget instructions](https://support.apple.com/en-gb/118610) and [Scriptable’s widget families](https://scriptable.app/docs/reference/config/).

### Keep it current

The copy contains the weekly routine, exceptions for today and the next six dates, and the current timer. Checkmarks affect which task appears. The file omits the checkmark history, app usage, outdoor logs, audio settings and backup data. Only share the file with the intended destination.

**Send a new copy after changes** such as checking off a task, switching Easy Mode on or off, changing a phone-free rule or starting or stopping a timer. The script uses the iPhone clock to follow the imported schedule. After the seven dates, it continues with the weekly routine. To see a monthly activity on the Lock Screen, send a copy during the seven-day window that includes it. You only need to copy the code again when the script itself changes.

An orange dot on the bell means the plan has changed or the last export needs refreshing. The timestamp in **Lock Screen widget** records when Daymark made the file. Only Scriptable can confirm an import. **Forget export reminder** clears the dot and timestamp while leaving the imported copy in place.

The widget asks to refresh at activity and phone-rule boundaries. [iOS chooses the actual refresh time](https://scriptable.app/docs/reference/listwidget/#refreshafterdate), so a short sprint may be missed. If the displayed end time has passed, check Today. To verify the last import, run Daymark in Scriptable and choose **Preview widget**.

Hiding the web banner does not remove a separate widget. Remove it in Lock Screen customization to hide it immediately. To clear its saved schedule, run Daymark in Scriptable and choose **Remove plan**.

### During music playback

Open **Bell → Lock Screen widget** and turn on **Live activity in audio controls** if available. Daymark can update the [media title and subtitle](https://developer.mozilla.org/en-US/docs/Web/API/MediaSession/metadata) as the current activity changes. This works independently of the Scriptable file. It requires Daymark audio, a visible in-app banner and support from the media player. iOS can suspend updates.

The setting starts off. When enabled it can reveal titles, times and phone rules to anyone looking at the Lock Screen or connected media displays. Your custom banner message stays private in audio controls. Disable the switch to return to track names.

## Keep edits after an update

Open the same Home Screen icon after a release. A weekly default belongs in **Routines**. Editing a block in Today or Week changes one date by default. The laptop and phone each keep their own copy.

In Settings, **Before last update** holds the plan from when this installation first opened a new build. **Previous plan** holds the copy from before the last schedule edit or restore. **Earlier plans** shows additional dated copies when available. Daymark retains up to five recent checkpoints within a local size limit.

To recover one routine, open the copy you want, choose **What to restore**, select the weekday and tap **Restore selected schedule**. Date-specific changes stay in place. Choose **Today only** to restore the current date and its hours. **Schedule from today onward** also brings back routines, upcoming overrides and phone rules. Each of these choices keeps your settings, music and Insights. **Everything** replaces the entire plan, saved activities, settings and Insights and switches off device alerts.

Keep a separate backup file before changing domains, clearing storage or deleting Daymark. All automatic copies share this installation’s storage. See [release and recovery instructions](../README.md#keep-your-edits-through-releases).

## Choose gym days, meals and activities

1. Tap **Plan my week**. Open a walk, gym visit, meal or focus session to choose days, duration and an optional exact start. Set a focus location, enter a work instruction or add a meal cue. **Different settings by day** lets you change individual weekdays.
2. Tap **Continue**. Use **Add from activity library** and **Add phone-free time** as often as needed. In **Preview week**, check conflicts before applying. **Find another time** uses the offered alternatives. Turn off **Repeat this routine weekly** for a seven-day plan only.
3. Under **Quick start** on Today, tap **Activity library**. Try **Cook a meal → Weekly** and choose the days, or choose **Once** for one date. **Monthly** follows the first date and uses the last day of a shorter month when needed. **Intermittent fasting** is a five-minute reminder you can edit.
4. To skip a routine, open it in **Week**, tap **Delete** and check the dates. **Rest of this week** stops at Sunday and leaves next week alone. **This and all future days** removes matching repeats. Both preserve pins and checkmarks. To end a monthly series, open **Routines → Monthly routines**.

## Save a personal activity

Tap **Today → Activity library → New activity**. Name it, set its preferred start time and minutes, then tap **Save to library**. You can also open a block and tap **Save a copy to library**. Neither action adds a new event to your day.

Tap a row under **My activities** to schedule it. Use its pencil to edit or remove the saved copy. Activities already on your calendar keep their original details.

To bring your library from a laptop, export a backup there. On iPhone, choose **Settings → Restore**, open the file, select **Activity library only** and tap **Restore activity library**. This replaces the phone’s saved activities and leaves its schedule alone.

## Protect a time or restart today

For a weekly walk, open **Routines**, choose its weekday, tap the walk and enable **Pin this time**. To protect a single date, use **Week**. You can review pins, completed blocks and changes to other edits on the week preview.

The orange dot on the timeline shows where you are between waking and bedtime. Check **Next pin** for your closest upcoming appointment. Quick sessions and sprint audio stop for pins, including an appointment added after the timer started.

Tap **Easy mode** under the banner to simplify the rest of today. Choose what stays and answer two questions about energy and priorities, or tap **Decide for me**. Check the preview and tap **Use this plan**. The original schedule returns when you exit or at midnight. Resend your iPhone plan if the changes should affect alerts and the widget.

For a single choice, tap **Help me decide**. Try **Focus at home** and **Work at a café**, or add your own possibilities. Set **Time available** and tap **Continue**. The questions change with the shortlist. Choose **Try another** for a different recommendation. Starting the short timer leaves the schedule intact.

## Start a phone-free focus session

1. Tap the headphones and choose **Focus**. Keep **Stillwater** for soft keys, or tap **Daybreak** for felt piano or **Ember** for a warm beat. Focus remembers your choice on this iPhone. Start quietly with the pulse off.
2. During scheduled focus time, tap the track name beside **Start** to include audio. Then start the sprint. It keeps your instruction and offers only the time left, up to 25 minutes. Daymark remembers the sound setting. For a different length, use the Focus tile under Quick start. Set your phone aside. The sound fades out with the sprint and your regular mixer timer stays saved.
3. If iOS offers media controls, try pausing and resuming without reopening Daymark. iOS can interrupt playback on lock or when switching apps. Reopen Daymark and tap the play icon if needed. The timer continues to follow the clock.
4. The planner saves first. Check **Settings** for offline readiness while about 30 MiB of audio downloads. To check offline access, try one music track and the shore recording in Airplane Mode. If a recording is missing, reconnect and tap **Retry audio** on Today. The three noise colors and Slow waves are generated on the phone.

Tap the headphones to try the suggested soundscape outside focus time. **Return to my mix** stops the temporary soundscape. Your saved track stays selected.

Open **All music & sound settings** for the full library. For a soft cabin hum on its own, choose **Music → No music** and **Ambience → Airplane cabin**.

For a spatial mix, put on stereo headphones, tap **8D** and press Play. Start with **8D motion → Gentle** if you prefer less movement. If you have enabled mono sound for accessibility, you can still enjoy the music with **8D motion → Off**.

See the [sound settings and evidence](sound-research.md) for stereo tone options and a personal comparison with silence.

## Start with one reminder

Set one evening phone-free window under **Routines**, for example 21:00 to 07:00. Pick the days it starts. Add an evening block with a message such as “Charge the phone outside the bedroom. Read one page.” Edit any conflicting block that already has its own no-phone cue. Independent cues are combined.

Open the bell and turn on **Device notifications** if you want to try them. Allow the request and verify the test. iOS controls permission, sound, presentation and Focus settings. The app checks for changes when running and when it resumes. A prior notification can remain after a change while the app sleeps. Open Daymark for the authoritative current state. **Banner options → Hide banner and silence alerts** disables Daymark’s banner and running alerts. Scriptable alerts, imported Calendar events and Shortcuts automations are managed separately.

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

In Settings, open **Screen Time → App & Website Activity** and turn it on if needed. Use **See All App & Website Activity**, select **Day**, and check the intended device if multiple devices contribute to the report. Enter only the totals you care about in **Insights → Log time**. You can enter outdoor minutes on their own. The seven-day view also counts completed walks from your checkmarks. It never turns scheduled walks into outdoor minutes. The app’s own visible-time estimate is separate. [Apple’s Screen Time guide](https://support.apple.com/en-euro/guide/iphone/iphbfa595995/ios) explains reports. For enforced limits, configure [Downtime or App Limits](https://support.apple.com/guide/iphone/set-schedules-with-screen-time-iphb0c7313c9/ios) in iOS.
