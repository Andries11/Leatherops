import { Priority } from '../types';
import { Badge } from './ui/badge';

interface PriorityBadgeProps {
  priority: Priority;
}

export function PriorityBadge({ priority }: PriorityBadgeProps) {
  const variants = {
    low: 'bg-accent/20 text-accent-foreground hover:bg-accent/30',
    medium: 'bg-secondary/30 text-secondary-foreground hover:bg-secondary/40',
    high: 'bg-amber-100 text-amber-800 hover:bg-amber-200',
    urgent: 'bg-destructive/20 text-destructive hover:bg-destructive/30',
  };

  const labels = {
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    urgent: 'Urgent',
  };

  return (
    <Badge variant="secondary" className={variants[priority]}>
      {labels[priority]}
    </Badge>
  );
}
