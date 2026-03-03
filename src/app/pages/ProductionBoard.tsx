import { useState } from 'react';
import { JobStatus, Job } from '../types';
import { mockJobs } from '../data/mockData';
import { KanbanColumn } from '../components/kanban/KanbanColumn';
import { JobCardModal } from '../components/modals/JobCardModal';
import { PricingCalculatorDrawer } from '../components/pricing/PricingCalculatorDrawer';
import { Button } from '../components/ui/button';
import { Calculator, Plus } from 'lucide-react';
import { AddJobModal } from '../components/modals/AddJobModal';
import { toast } from 'sonner';

const columns: { id: JobStatus; title: string }[] = [
  { id: 'new', title: 'New Orders' },
  { id: 'design', title: 'Design' },
  { id: 'cutting', title: 'Cutting' },
  { id: 'stitching', title: 'Stitching' },
  { id: 'quality-check', title: 'Quality Check' },
  { id: 'completed', title: 'Completed' },
];

export function ProductionBoard() {
  const [jobs, setJobs] = useState<Job[]>(mockJobs);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const moveJob = (jobId: string, newStatus: JobStatus) => {
    setJobs((prevJobs) =>
      prevJobs.map((job) => {
        if (job.id === jobId) {
          toast.success('Job status updated', {
            description: `Moved to ${columns.find(c => c.id === newStatus)?.title}`,
          });
          return { ...job, status: newStatus };
        }
        return job;
      })
    );
  };

  const getJobsByStatus = (status: JobStatus) => {
    return jobs.filter((job) => job.status === status);
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-8 py-6 bg-card border-b border-border">
        <div>
          <h1 className="text-3xl font-semibold text-foreground mb-2">Production Board</h1>
          <p className="text-muted-foreground">
            Manage your leather goods workflow from order to completion
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            variant="outline"
            onClick={() => setIsCalculatorOpen(true)}
            className="space-x-2"
          >
            <Calculator className="w-4 h-4" />
            <span>Pricing Calculator</span>
          </Button>
          <Button onClick={() => setIsAddModalOpen(true)} className="space-x-2">
            <Plus className="w-4 h-4" />
            <span>New Job</span>
          </Button>
        </div>
      </div>

      {/* Kanban Board */}
      <div className="flex-1 overflow-x-auto bg-background">
        <div className="inline-flex h-full min-w-full p-8 space-x-6">
          {columns.map((column) => (
            <KanbanColumn
              key={column.id}
              status={column.id}
              title={column.title}
              jobs={getJobsByStatus(column.id)}
              onJobClick={setSelectedJob}
              onMoveJob={moveJob}
            />
          ))}
        </div>
      </div>

      {/* Modals & Drawers */}
      {selectedJob && (
        <JobCardModal
          job={selectedJob}
          open={!!selectedJob}
          onOpenChange={(open) => !open && setSelectedJob(null)}
          onUpdateJob={(updatedJob) => {
            setJobs((prevJobs) =>
              prevJobs.map((job) => (job.id === updatedJob.id ? updatedJob : job))
            );
            setSelectedJob(null);
          }}
        />
      )}
      
      <PricingCalculatorDrawer
        open={isCalculatorOpen}
        onOpenChange={setIsCalculatorOpen}
      />

      <AddJobModal open={isAddModalOpen} onOpenChange={setIsAddModalOpen} />
    </div>
  );
}