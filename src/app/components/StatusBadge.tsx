import { JobStatus } from '../types';
import { Badge } from './ui/badge';

interface StatusBadgeProps {
  status: JobStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const variants = {
    new: 'bg-blue-100 text-blue-800 hover:bg-blue-200',
    design: 'bg-purple-100 text-purple-800 hover:bg-purple-200',
    cutting: 'bg-secondary/30 text-secondary-foreground hover:bg-secondary/40',
    stitching: 'bg-amber-100 text-amber-800 hover:bg-amber-200',
    'quality-check': 'bg-orange-100 text-orange-800 hover:bg-orange-200',
    completed: 'bg-accent/30 text-accent-foreground hover:bg-accent/40',
  };

  const labels = {
    new: 'New',
    design: 'Design',
    cutting: 'Cutting',
    stitching: 'Stitching',
    'quality-check': 'Quality Check',
    completed: 'Completed',
  };

  return (
    <Badge variant="secondary" className={variants[status]}>
      {labels[status]}
    </Badge>
  );
}
