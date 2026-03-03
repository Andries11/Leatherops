import { useDrop } from 'react-dnd';
import { Job, JobStatus } from '../../types';
import { JobCard } from './JobCard';
import { Plus } from 'lucide-react';
import { Button } from '../ui/button';

interface KanbanColumnProps {
  status: JobStatus;
  title: string;
  jobs: Job[];
  onJobClick: (job: Job) => void;
  onMoveJob: (jobId: string, newStatus: JobStatus) => void;
}

export function KanbanColumn({ status, title, jobs, onJobClick, onMoveJob }: KanbanColumnProps) {
  const [{ isOver }, drop] = useDrop(() => ({
    accept: 'JOB_CARD',
    drop: (item: { jobId: string }) => {
      onMoveJob(item.jobId, status);
    },
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  }));

  return (
    <div
      ref={drop}
      className={`flex flex-col w-80 flex-shrink-0 bg-muted/30 rounded-xl border-2 transition-all ${
        isOver ? 'bg-accent/20 border-accent border-dashed scale-[1.02]' : 'border-border'
      }`}
    >
      {/* Column Header */}
      <div className="p-4 border-b border-border">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-semibold text-foreground">{title}</h3>
          <span className="px-2 py-1 bg-card rounded-md text-xs font-medium text-muted-foreground">
            {jobs.length}
          </span>
        </div>
      </div>

      {/* Cards Container */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-3">
              <Plus className="w-8 h-8 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">No jobs in this stage</p>
          </div>
        ) : (
          jobs.map((job) => <JobCard key={job.id} job={job} onClick={() => onJobClick(job)} />)
        )}
      </div>

      {/* Add Card Button */}
      <div className="p-4 border-t border-border">
        <Button variant="ghost" className="w-full justify-start text-muted-foreground" size="sm">
          <Plus className="w-4 h-4 mr-2" />
          Add Card
        </Button>
      </div>
    </div>
  );
}