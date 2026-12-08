/**
 * How well a page or setting matches what was typed: 0 is no match. Every typed word has to start one of the words in
 * its name or its other words ("tab" finds Tabs and Tables, "pay later" finds Tabs (pay later)). A name that starts
 * with what was typed comes first, then one that has it, then a match on the other words only.
 */
export function matchScore(query: string, name: string, words: readonly string[]): number {
  const typed = tokens(query)
  if (!typed.length) return 0
  const nameTokens = tokens(name)
  const allTokens = [...nameTokens, ...words.flatMap(tokens)]
  if (!typed.every((word) => allTokens.some((token) => token.startsWith(word)))) return 0
  const lowerName = name.toLowerCase()
  const lowerQuery = query.trim().toLowerCase()
  if (lowerName.startsWith(lowerQuery)) return 4
  if (typed.every((word) => nameTokens.some((token) => token.startsWith(word)))) return 3
  if (words.some((word) => word.startsWith(lowerQuery))) return 2
  return 1
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}
