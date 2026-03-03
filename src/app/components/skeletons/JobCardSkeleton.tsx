import { Card } from '../ui/card';
import { Skeleton } from '../ui/skeleton';

export function JobCardSkeleton() {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between mb-3">
        <Skeleton className="w-8 h-8 rounded" />
        <Skeleton className="w-16 h-5 rounded-full" />
      </div>
      <Skeleton className="h-5 w-3/4 mb-2" />
      <Skeleton className="h-4 w-1/2 mb-3" />
      <Skeleton className="h-4 w-full mb-2" />
      <div className="flex items-center justify-between pt-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-12" />
      </div>
    </Card>
  );
}

export function KanbanColumnSkeleton() {
  return (
    <div className="flex flex-col w-80 flex-shrink-0 bg-muted/30 rounded-xl border border-border">
      <div className="p-4 border-b border-border">
        <Skeleton className="h-6 w-32 mb-1" />
      </div>
      <div className="flex-1 p-4 space-y-3">
        <JobCardSkeleton />
        <JobCardSkeleton />
        <JobCardSkeleton />
      </div>
    </div>
  );
}
