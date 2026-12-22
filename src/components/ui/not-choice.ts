// A choice in a filter is off, chosen, or NOT chosen: never both. Each returns the new [value, not].

const without = (list: string[], option: string) => list.filter((item) => item !== option)

// A tap: on, or off again (also from NOT).
export function tapChoice(option: string, value: string[], not: string[] = []): [string[], string[]] {
  const set = value.includes(option) || not.includes(option)
  return [set ? without(value, option) : [...value, option], without(not, option)]
}

// Press and hold: NOT, or off again.
export function holdChoice(option: string, value: string[], not: string[]): [string[], string[]] {
  return [without(value, option), not.includes(option) ? without(not, option) : [...not, option]]
}
