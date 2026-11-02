export type MentionUser = { id: string; name: string }

export type MentionSegment =
  | { type: "text"; text: string }
  | { type: "mention"; name: string; userId: string }

// Must match apps/api/src/posts/mentions.ts so the server notifies exactly what the UI links.
const MENTION_RE = /@\[([^\]\n]{1,100})\]\(([^)\s]{1,255})\)/g

export function parseMentions(text: string): MentionSegment[] {
  const segments: MentionSegment[] = []
  let last = 0

  for (const match of text.matchAll(MENTION_RE)) {
    const start = match.index ?? 0
    if (start > last) {
      segments.push({ type: "text", text: text.slice(last, start) })
    }
    segments.push({ type: "mention", name: match[1], userId: match[2] })
    last = start + match[0].length
  }

  if (last < text.length) {
    segments.push({ type: "text", text: text.slice(last) })
  }
  return segments
}

/** `@[Lan](u2)` -> `@Lan`, for plain-text contexts such as an edit box. */
export function stripMentions(text: string): string {
  return text.replace(MENTION_RE, "@$1")
}

/** Unique mentioned users in a stored text, used to pre-fill an edit box. */
export function extractMentions(text: string): MentionUser[] {
  const byId = new Map<string, MentionUser>()
  for (const seg of parseMentions(text)) {
    if (seg.type === "mention") byId.set(seg.userId, { id: seg.userId, name: seg.name })
  }
  return [...byId.values()]
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function safeMentionName(name: string) {
  return name.replace(/[[\]\n\r]/g, "").trim().slice(0, 100)
}

/**
 * Turns the plain `@Lan` the user sees into the stored `@[Lan](u2)` form.
 * Only users picked from the suggestion list are converted; a typed `@Lan`
 * that was never picked stays plain text.
 */
export function serializeMentions(text: string, mentions: MentionUser[]): string {
  const byName = new Map<string, MentionUser>()
  for (const m of mentions) {
    const name = safeMentionName(m.name)
    if (name) byName.set(name, { id: m.id, name })
  }
  if (byName.size === 0) return text

  const names = [...byName.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp)
  const re = new RegExp(`@(${names.join("|")})(?=$|[^\\p{L}\\p{N}_])`, "gu")
  return text.replace(re, (_full, name: string) => {
    const user = byName.get(name)
    return user ? `@[${user.name}](${user.id})` : `@${name}`
  })
}
