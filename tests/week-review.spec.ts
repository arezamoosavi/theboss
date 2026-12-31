import { expect, test } from '@playwright/test'
import type { Data } from '../src/model'

test('a Monday home focus session moves only Monday lunch on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 350, height: 740 })
  await page.clock.setFixedTime(new Date('2027-01-04T11:00:00+01:00'))
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const dialog = page.getByRole('dialog', { name: 'Plan my week' })
  const card = (name: string) => dialog.locator('.planner-card > summary').filter({ hasText: name })
  const focus = dialog.getByRole('group', { name: 'Focus at a café schedule' })
  const lunch = dialog.getByRole('group', { name: 'Lunch schedule' })

  await button('Plan my week').click()
  await card('Focus at a café').click()
  await focus.getByLabel('What will you work on?').fill('Review the design brief.')
  await focus.getByText('Different settings by day').click()
  await focus.locator('.planner-override > summary').filter({ hasText: 'Mon' }).click()
  await focus.getByLabel('Mon location').selectOption('Home')
  await focus.getByLabel('Mon length in minutes').fill('30')
  await focus.getByRole('switch', { name: /Mon Focus at an exact time/ }).click()
  await focus.getByLabel('Mon Focus starts').fill('12:00')
  await card('Lunch').click()
  const location = lunch.getByRole('combobox', { name: 'Lunch location', exact: true })
  await expect(location).toHaveValue('Outside')
  await location.selectOption('Home')
  await lunch.getByRole('switch', { name: /Lunch at an exact time/ }).click()
  await expect(lunch.getByLabel('Lunch starts', { exact: true })).toHaveValue('12:00')
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)

  await button('Continue').click()
  await button('Preview week').click()
  await expect(button('Use this plan')).toBeDisabled()
  const conflicts = dialog.getByRole('region', { name: 'Scheduling conflicts' })
  await expect(conflicts).toContainText('Lunch at home · Try 12:30')
  await button('Find another time').click()
  await expect(conflicts).toHaveCount(0)
  const preview = dialog.getByRole('region', { name: 'Day preview' })
  await expect(preview).not.toContainText('Focus at a café')
  await expect(preview).toContainText('12:30–13:15')
  await button('Use this plan').click()
  await expect(dialog).toHaveCount(0)
  await page.reload()

  const [monday, tuesday] = await page.evaluate(
    () => JSON.parse(localStorage.getItem('daymark-v2')!).plan.routine as Data['routine'],
  )
  expect(monday).toContainEqual(
    expect.objectContaining({
      start: 720,
      end: 750,
      title: 'Focus sprint',
      message: 'Review the design brief.',
    }),
  )
  expect(monday).toContainEqual(
    expect.objectContaining({ start: 750, end: 795, title: 'Lunch at home' }),
  )
  expect(tuesday).toContainEqual(
    expect.objectContaining({ start: 720, end: 765, title: 'Lunch at home' }),
  )
  expect(tuesday).toContainEqual(expect.objectContaining({ start: 780, title: 'Focus at a café' }))

  await button('Plan my week').click()
  await card('Lunch').click()
  await expect(location).toHaveValue('Home')
  await lunch.getByText('Different settings by day').click()
  await lunch.locator('.planner-override > summary').filter({ hasText: 'Mon' }).click()
  await expect(lunch.getByLabel('Mon Lunch starts')).toHaveValue('12:30')
})
