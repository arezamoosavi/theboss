// Daymark for Scriptable • iPhone Lock Screen
// Paste into a new script named Daymark. Enable File URLs and Plain Text
// in its share sheet inputs. This script makes no network requests.
const files = FileManager.local()
const path = files.joinPath(files.libraryDirectory(), 'daymark-widget-1.json')
const pad = (n) => String(n).padStart(2, '0')
const dayKey = (d) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
const alertPrefix = 'daymark-local-v1-'
const dayMs = 86400000

function readPlan(text) {
  if (typeof text !== 'string' || text.length > 2000000) throw Error()
  const plan = JSON.parse(text)
  const label = (row) =>
    row &&
    typeof row.title === 'string' &&
    row.title.length > 0 &&
    row.title.length <= 50 &&
    typeof row.phone === 'boolean' &&
    (row.phoneDays === undefined ||
      (row.phone && Number.isInteger(row.phoneDays) && row.phoneDays >= 0 && row.phoneDays <= 8)) &&
    typeof row.until === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(row.until) &&
    (row.phoneUntil === undefined ||
      (row.phone &&
        typeof row.phoneUntil === 'string' &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(row.phoneUntil))) &&
    (row.cue === undefined || (typeof row.cue === 'string' && row.cue.length <= 120))
  const day = (rows) =>
    Array.isArray(rows) &&
    rows.length > 0 &&
    rows.length <= 1440 &&
    rows.every(
      (r, i) =>
        label(r) &&
        Number.isInteger(r.at) &&
        r.at < 1440 &&
        (i === 0 ? r.at === 0 : r.at > rows[i - 1].at),
    )
  if (
    !plan ||
    plan.format !== 'daymark-widget-1' ||
    !Number.isSafeInteger(plan.created) ||
    (plan.countdown !== undefined && typeof plan.countdown !== 'boolean') ||
    (plan.alerts !== undefined &&
      (!Array.isArray(plan.alerts) ||
        plan.alerts.length > 7 * 1440 ||
        !plan.alerts.every(
          (item, i) =>
            item &&
            typeof item.title === 'string' &&
            item.title.trim().length &&
            item.title.length <= 50 &&
            Number.isSafeInteger(item.at) &&
            item.at > (i ? plan.alerts[i - 1].at : plan.created) &&
            item.at <= plan.created + 8 * dayMs &&
            Number.isSafeInteger(item.end) &&
            item.end > item.at &&
            item.end <= item.at + 10 * dayMs &&
            (item.phoneEnd === undefined ||
              (Number.isSafeInteger(item.phoneEnd) &&
                item.phoneEnd > item.at &&
                item.phoneEnd <= item.at + 10 * dayMs)),
        ))) ||
    !Array.isArray(plan.week) ||
    plan.week.length !== 7 ||
    !plan.week.every(day) ||
    !plan.dates ||
    Array.isArray(plan.dates) ||
    typeof plan.dates !== 'object' ||
    Object.keys(plan.dates).length > 7 ||
    !Object.keys(plan.dates).every((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && day(plan.dates[k])) ||
    !Array.isArray(plan.timers) ||
    !plan.timers.every(
      (t) => label(t) && Number.isSafeInteger(t.from) && Number.isSafeInteger(t.end) && t.end > t.from,
    )
  )
    throw Error()
  return plan
}

function stateAt(plan, now) {
  const minute = now.getHours() * 60 + now.getMinutes()
  const rows = plan.dates[dayKey(now)] || plan.week[(now.getDay() + 6) % 7]
  const next = rows.find((r) => r.at > minute)
  const row = rows[next ? rows.indexOf(next) - 1 : rows.length - 1]
  const change = new Date(now)
  change.setHours(0, next ? next.at : 1440, 0, 0)
  const delta = now.getTimezoneOffset() - change.getTimezoneOffset()
  if (delta && change <= now && next) {
    const candidate = new Date(+change + delta * 60000)
    if (candidate.getHours() * 60 + candidate.getMinutes() === next.at) change.setTime(+candidate)
  }
  let active = row
  let refresh = +change
  for (const t of plan.timers) {
    if (+now >= t.from && +now < t.end) {
      active = t
      refresh = Math.min(refresh, t.end)
    } else if (t.from > +now) refresh = Math.min(refresh, t.from)
  }
  // Request a refresh at the next change. iOS controls actual timing.
  return { active, refresh: new Date(Math.min(refresh, +now + 60 * 60 * 1000)) }
}

function deadline(active, now) {
  if (!active.phoneUntil && active.end) return new Date(active.end)
  const [hour, minute] = (active.phoneUntil || active.until).split(':').map(Number)
  const end = new Date(now)
  end.setDate(now.getDate() + (active.phoneDays || 0))
  end.setHours(hour, minute, 0, 0)
  // Choose the second occurrence of a repeated hour when necessary.
  if (+end <= +now && end.getTimezoneOffset() !== now.getTimezoneOffset()) {
    const later = new Date(+end + (now.getTimezoneOffset() - end.getTimezoneOffset()) * 60000)
    if (later.getHours() === hour && later.getMinutes() === minute) return later
  }
  return end
}

function draw(plan) {
  const w = new ListWidget()
  w.setPadding(0, 0, 0, 0)
  const line = (value, font) => {
    const text = w.addText(value.replace(/\s+/g, ' '))
    text.font = font
    text.lineLimit = 1
    text.minimumScaleFactor = 0.76
  }
  if (!plan) {
    line('Daymark', Font.boldSystemFont(15))
    line('Open the script to set up', Font.mediumSystemFont(11))
    return w
  }
  const now = new Date()
  const { active, refresh } = stateAt(plan, now)
  w.refreshAfterDate = refresh
  const phone = active.phone && active.title !== 'No phone'
  if (config.widgetFamily === 'accessoryInline') {
    line(
      active.phoneUntil
        ? active.title + ' · ' + active.until + ' · No phone to ' + active.phoneUntil
        : active.title + (phone ? ' · No phone' : '') + ' · ' + active.until,
      Font.mediumSystemFont(12),
    )
  } else {
    w.addSpacer()
    const end = plan.countdown && active.phone && w.addDate && deadline(active, now)
    const timer = end && +end > +now
    line(
      active.title + (timer && active.phoneUntil ? ' · ' + active.until : ''),
      Font.boldRoundedSystemFont(15),
    )
    w.addSpacer(2)
    line(
      timer
        ? 'No phone until ' + (active.phoneUntil || active.until)
        : (phone && !active.phoneUntil ? 'No phone · ' : '') + 'Until ' + active.until,
      Font.semiboldSystemFont(12),
    )
    if (timer) {
      w.addSpacer(1)
      const date = w.addDate(end)
      date.font = Font.boldRoundedSystemFont(14)
      date.applyTimerStyle()
    } else if (active.phoneUntil) {
      w.addSpacer(1)
      line('No phone until ' + active.phoneUntil, Font.mediumSystemFont(11))
    } else if (active.cue) {
      w.addSpacer(1)
      line(active.cue, Font.mediumSystemFont(11))
    }
    w.addSpacer()
  }
  return w
}

async function ask(title, message, actions, cancel) {
  const a = new Alert()
  a.title = title
  a.message = message
  for (const action of actions) a.addAction(action)
  if (cancel) a.addCancelAction('Cancel')
  return await a.presentAlert()
}

function readFile(file) {
  const local = file.startsWith('file:///') ? decodeURIComponent(file.slice(7)) : file
  return files.readString(local)
}

// Pending notifications are shared with other scripts. Reuse an identifier
// for the same instant and only remove stale entries in Daymark's namespace.
async function updateAlerts(items) {
  try {
    const pending = await Notification.allPending()
    const ours = pending.filter((n) => n.identifier.startsWith(alertPrefix))
    const room = Math.max(0, 60 - (pending.length - ours.length))
    const now = +new Date()
    const future = items.filter((a) => a.at > now && a.at <= now + 8 * dayMs)
    const batch = future.slice(0, room)
    const ids = new Set(batch.map((a) => alertPrefix + a.at))
    const old = ours.map((n) => n.identifier).filter((id) => !ids.has(id))
    if (old.length) await Notification.removePending(old)
    const time = (ms) => pad(new Date(ms).getHours()) + ':' + pad(new Date(ms).getMinutes())
    let count = 0
    for (const a of batch) {
      if (a.at <= +new Date()) continue
      const notice = new Notification()
      notice.identifier = alertPrefix + a.at
      notice.title = a.title.replace(/\s+/g, ' ')
      notice.body = a.phoneEnd
        ? (a.phoneEnd !== a.end ? 'Until ' + time(a.end) + '. ' : '') +
          'Phone-free until ' +
          time(a.phoneEnd) +
          '.'
        : 'Until ' + time(a.end) + '.'
      notice.sound = 'default'
      notice.setTriggerDate(new Date(a.at))
      await notice.schedule()
      count++
    }
    if (items.length) {
      let message = count
        ? count + ' scheduled through ' + new Date(batch[batch.length - 1].at).toLocaleString() + '.'
        : future.length
          ? 'No space left for more alerts in Scriptable.'
          : 'No future alerts in this file.'
      if (future.length > batch.length)
        message += ' Run Daymark in Scriptable and choose Schedule next alerts as space opens up.'
      await ask('Daymark alerts', message, ['OK'], false)
    }
    return true
  } catch {
    await ask(
      'Check Daymark alerts',
      'Some alerts may be missing or out of date. Allow notifications for Scriptable in Settings, then run Daymark in Scriptable and retry.',
      ['OK'],
      false,
    )
    return false
  }
}

async function main() {
  let saved = null
  if (files.fileExists(path)) {
    try {
      saved = readPlan(files.readString(path))
    } catch {}
  }
  if (config.runsInWidget || config.runsInAccessoryWidget) {
    Script.setWidget(draw(saved))
    return
  }
  const file = (args.fileURLs || [])[0]
  let text = (args.plainTexts || [])[0]
  if (file) text = readFile(file)
  if (!text) {
    if (config.runsInActionExtension) throw Error()
    const menu = await ask(
      'Daymark',
      saved
        ? 'Plan from ' +
            new Date(saved.created).toLocaleString() +
            '. Send a new copy after changes in Daymark.'
        : 'Save the widget plan from Daymark’s bell to On My iPhone, then choose the file here.',
      saved
        ? [
            'Choose widget file',
            'Preview widget',
            'Remove plan',
            ...(saved.alerts ? ['Stop Daymark alerts', 'Schedule next alerts'] : []),
          ]
        : ['Choose widget file'],
      true,
    )
    if (menu < 0) return
    if (menu === 1) return await draw(saved).presentAccessoryRectangular()
    if (menu === 4) return await updateAlerts(saved.alerts)
    if (menu === 3) {
      if (await updateAlerts([])) {
        delete saved.alerts
        files.writeString(path, JSON.stringify(saved))
        await ask('Daymark alerts stopped', 'Your widget will keep working.', ['OK'], false)
      }
      return
    }
    if (menu === 2) {
      if (
        (await ask(
          'Remove widget plan?',
          'Pending Daymark alerts will stop. The widget will clear on its next refresh.',
          ['Remove'],
          true,
        )) === 0 &&
        (!saved.alerts || (await updateAlerts([])))
      )
        files.remove(path)
      return
    }
    const selected = await DocumentPicker.openFile()
    if (!selected) return
    text = readFile(selected)
  }
  const incoming = readPlan(text)
  const current = stateAt(incoming, new Date()).active
  const older = saved && incoming.created < saved.created
  const future = incoming.alerts && incoming.alerts.filter((a) => a.at > +new Date()).length
  const choice = await ask(
    older ? 'Replace with an older plan?' : 'Update Lock Screen?',
    current.title +
      ' · Until ' +
      current.until +
      '\nYour activity titles and any included cues will be visible while locked.' +
      (future
        ? '\nReplace Daymark alerts and schedule up to ' +
          Math.min(future, 60) +
          ' on this iPhone. Titles may appear on the Lock Screen.'
        : saved && saved.alerts
          ? '\nPending Daymark alerts will stop.'
          : ''),
    ['Use this plan'],
    true,
  )
  if (choice !== 0) return
  if (!incoming.alerts && saved && saved.alerts && !(await updateAlerts([]))) return
  files.writeString(path, JSON.stringify(incoming))
  if (incoming.alerts) await updateAlerts(incoming.alerts)
  if (!config.runsInActionExtension) await draw(incoming).presentAccessoryRectangular()
}
try {
  await main()
} catch {
  await ask(
    'Couldn’t open the widget plan',
    'Choose Daymark-widget.txt from the Lock Screen setup in Daymark.',
    ['OK'],
    false,
  )
}
Script.complete()
