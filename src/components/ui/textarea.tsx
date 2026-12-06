import * as React from "react";

import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-lg border border-input bg-background px-3 py-2 text-base transition-[color,box-shadow,background-color,border-color] outline-none placeholder:text-muted-foreground hover:bg-accent/30 focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-background aria-invalid:border-destructive md:text-sm dark:bg-input/30 dark:hover:bg-input/40",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
