import * as React from "react"

import { cn } from "@/lib/utils"

const REVEAL_DELAY_MS = 200
const HANDOFF_MS = 250

let mountedCount = 0
let lastUnmountAt = Number.NEGATIVE_INFINITY
let sessionStart = Number.NEGATIVE_INFINITY

function revealDelay() {
  const now = performance.now()
  const lastSeen = Math.max(lastUnmountAt, sessionStart)
  if (mountedCount === 0 && now - lastSeen > HANDOFF_MS) {
    sessionStart = now
  }
  return Math.round(sessionStart + REVEAL_DELAY_MS - now)
}

function Skeleton({
  className,
  style,
  ...props
}: React.ComponentProps<"div">) {
  const [delay] = React.useState(revealDelay)

  React.useLayoutEffect(() => {
    mountedCount += 1
    return () => {
      mountedCount -= 1
      lastUnmountAt = performance.now()
    }
  }, [])

  return (
    <div
      data-slot="skeleton"
      className={cn("skeleton-pulse rounded-md bg-accent", className)}
      style={{ "--skeleton-delay": `${delay}ms`, ...style } as React.CSSProperties}
      {...props}
    />
  )
}

export { Skeleton }
