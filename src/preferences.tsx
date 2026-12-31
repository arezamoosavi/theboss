export const flipDay = (days: number[], i: number) =>
  days.includes(i) ? days.filter((d) => d !== i) : [...days, i].sort()
