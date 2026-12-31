// Daymark for Scriptable • iPhone Lock Screen
// Paste into a new script named Daymark. Enable File URLs and Plain Text
// in its share sheet inputs. This script makes no network requests.
const files = FileManager.local()
const path = files.joinPath(files.libraryDirectory(), 'daymark-widget-1.json')
const pad = (n) => String(n).padStart(2, '0')
const dayKey = (d) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')

function readPlan(text) {
  if (typeof text !== 'string' || text.length > 2000000) throw Error()
  const plan = JSON.parse(text)
  const label = (row) =>
    row &&
    typeof row.title === 'string' &&
    row.title.length > 0 &&
    row.title.length <= 50 &&
    typeof row.phone === 'boolean' &&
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
  const { active, refresh } = stateAt(plan, new Date())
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
    line(active.title, Font.boldRoundedSystemFont(15))
    w.addSpacer(2)
    line(
      (phone && !active.phoneUntil ? 'No phone · ' : '') + 'Until ' + active.until,
      Font.semiboldSystemFont(12),
    )
    if (active.phoneUntil) {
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
      saved ? ['Choose widget file', 'Preview widget', 'Remove plan'] : ['Choose widget file'],
      true,
    )
    if (menu < 0) return
    if (menu === 1) return await draw(saved).presentAccessoryRectangular()
    if (menu === 2) {
      if (
        (await ask(
          'Remove widget plan?',
          'The widget will clear on its next refresh. Daymark stays unchanged.',
          ['Remove'],
          true,
        )) === 0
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
  const choice = await ask(
    older ? 'Replace with an older plan?' : 'Update Lock Screen?',
    current.title +
      ' · Until ' +
      current.until +
      '\nYour activity titles and any included cues will be visible while locked.',
    ['Use this plan'],
    true,
  )
  if (choice !== 0) return
  files.writeString(path, JSON.stringify(incoming))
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
