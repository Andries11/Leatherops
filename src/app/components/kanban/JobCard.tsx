import { useDrag } from 'react-dnd';
import { Job } from '../../types';
import { PriorityBadge } from '../PriorityBadge';
import { Calendar, DollarSign, GripVertical } from 'lucide-react';
import { Card } from '../ui/card';

interface JobCardProps {
  job: Job;
  onClick: () => void;
}

export function JobCard({ job, onClick }: JobCardProps) {
  const [{ isDragging }, drag] = useDrag(() => ({
    type: 'JOB_CARD',
    item: { jobId: job.id },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  }));

  const productTypeIcons = {
    Wallet: '👛',
    Belt: '👔',
    Bag: '👜',
    Custom: '✨',
  };

  return (
    <Card
      ref={drag}
      onClick={onClick}
      className={`p-4 cursor-pointer hover:shadow-lg transition-all group border-2 ${
        isDragging ? 'opacity-50 rotate-2 scale-105 border-secondary' : 'border-transparent hover:border-secondary/30'
      }`}
    >
      {/* Drag Handle */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center space-x-2">
          <GripVertical className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
          <span className="text-2xl">{productTypeIcons[job.productType]}</span>
        </div>
        <PriorityBadge priority={job.priority} />
      </div>

      {/* Client Name */}
      <h4 className="font-semibold text-foreground mb-1">{job.clientName}</h4>
      
      {/* Product Type */}
      <p className="text-sm text-muted-foreground mb-3">{job.productType}</p>

      {/* Due Date */}
      <div className="flex items-center space-x-2 text-sm text-muted-foreground mb-2">
        <Calendar className="w-4 h-4" />
        <span>Due {new Date(job.dueDate).toLocaleDateString()}</span>
      </div>

      {/* Estimated Price */}
      <div className="flex items-center justify-between pt-3 border-t border-border">
        <div className="flex items-center space-x-2 text-sm font-medium">
          <DollarSign className="w-4 h-4 text-accent" />
          <span className="text-foreground">${job.estimatedPrice}</span>
        </div>
        {job.laborHours && (
          <span className="text-xs text-muted-foreground">{job.laborHours}h labor</span>
        )}
      </div>
    </Card>
  );
}