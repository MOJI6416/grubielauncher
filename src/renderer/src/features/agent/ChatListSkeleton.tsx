import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const CHAT_WIDTHS = ["w-4/5", "w-3/5", "w-2/3", "w-1/2", "w-3/4"];

export function ChatListSkeleton() {
  return (
    <div aria-busy className="mb-1.5 flex flex-col">
      <div className="flex h-5 items-center px-2 pb-1">
        <Skeleton className="h-2 w-14 rounded" />
      </div>
      {CHAT_WIDTHS.map((width, index) => (
        <div key={index} className="flex h-8 items-center px-2">
          <Skeleton className={cn("h-2.5 rounded", width)} />
        </div>
      ))}
    </div>
  );
}
