import { Fragment } from "react"
import Link from "next/link"

import { parseMentions } from "@/lib/mentions"

export function MentionText({ text }: { text: string }) {
  return (
    <>
      {parseMentions(text).map((seg, i) =>
        seg.type === "mention" ? (
          <Link
            key={i}
            href={`/profile/${encodeURIComponent(seg.userId)}`}
            className="font-medium text-primary hover:underline"
          >
            @{seg.name}
          </Link>
        ) : (
          <Fragment key={i}>{seg.text}</Fragment>
        )
      )}
    </>
  )
}
