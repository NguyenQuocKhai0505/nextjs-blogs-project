const MENTION_RE = /@\[([^\]\n]{1,100})\]\(([^)\s]{1,255})\)/g

export const MAX_MENTIONS = 10

export function extractMentionIds(text: string): string[] {
  const ids = new Set<string>()
  for (const match of text.matchAll(MENTION_RE)) {
    ids.add(match[2])
    if (ids.size >= MAX_MENTIONS) break
  }
  return [...ids]
}