import type { CSSProperties } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

import { cn } from "@/lib/utils"

export const TOASTER_OFFSET = { top: 44, right: 16, bottom: 20, left: 16 }
export const TOASTER_VISIBLE = 3

function Toaster({
  className,
  position = "bottom-center",
  offset = TOASTER_OFFSET,
  style,
  toastOptions,
  ...props
}: ToasterProps) {
  return (
    <Sonner
      position={position}
      offset={offset}
      expand
      gap={8}
      visibleToasts={TOASTER_VISIBLE}
      className={cn("toaster group", className)}
      style={
        {
          "--width": "min(30rem, calc(100vw - 2rem))",
          fontFamily: "var(--font-sans)",
          zIndex: 100,
          ...style,
        } as CSSProperties
      }
      toastOptions={{
        ...toastOptions,
        unstyled: true,
        classNames: {
          ...toastOptions?.classNames,
          toast: cn(
            "inset-x-0 mx-auto flex w-fit max-w-full justify-center rounded-xl font-sans",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            toastOptions?.classNames?.toast,
          ),
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
