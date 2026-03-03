import { useState } from 'react';
import { Job, JobStatus } from '../../types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import { PriorityBadge } from '../PriorityBadge';
import { StatusBadge } from '../StatusBadge';
import { Calendar, User, Package, DollarSign, Clock, FileText, Paperclip } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

interface JobCardModalProps {
  job: Job;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdateJob: (job: Job) => void;
}

export function JobCardModal({ job, open, onOpenChange, onUpdateJob }: JobCardModalProps) {
  const [editedJob, setEditedJob] = useState<Job>(job);

  const handleSave = () => {
    onUpdateJob(editedJob);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl flex items-center justify-between">
            <span>Job Details</span>
            <div className="flex items-center space-x-2">
              <StatusBadge status={editedJob.status} />
              <PriorityBadge priority={editedJob.priority} />
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-6 mt-6">
          {/* Left Column */}
          <div className="space-y-6">
            {/* Client Details */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center space-x-2">
                  <User className="w-5 h-5" />
                  <span>Client Details</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="clientName">Client Name</Label>
                  <Input
                    id="clientName"
                    value={editedJob.clientName}
                    onChange={(e) =>
                      setEditedJob({ ...editedJob, clientName: e.target.value })
                    }
                  />
                </div>
              </CardContent>
            </Card>

            {/* Product Details */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center space-x-2">
                  <Package className="w-5 h-5" />
                  <span>Product Details</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="productType">Product Type</Label>
                  <Select
                    value={editedJob.productType}
                    onValueChange={(value) =>
                      setEditedJob({ ...editedJob, productType: value as any })
                    }
                  >
                    <SelectTrigger id="productType">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Wallet">Wallet</SelectItem>
                      <SelectItem value="Belt">Belt</SelectItem>
                      <SelectItem value="Bag">Bag</SelectItem>
                      <SelectItem value="Custom">Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="status">Status</Label>
                  <Select
                    value={editedJob.status}
                    onValueChange={(value) =>
                      setEditedJob({ ...editedJob, status: value as JobStatus })
                    }
                  >
                    <SelectTrigger id="status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="new">New Orders</SelectItem>
                      <SelectItem value="design">Design</SelectItem>
                      <SelectItem value="cutting">Cutting</SelectItem>
                      <SelectItem value="stitching">Stitching</SelectItem>
                      <SelectItem value="quality-check">Quality Check</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="dueDate" className="flex items-center space-x-2">
                      <Calendar className="w-4 h-4" />
                      <span>Due Date</span>
                    </Label>
                    <Input
                      id="dueDate"
                      type="date"
                      value={editedJob.dueDate}
                      onChange={(e) =>
                        setEditedJob({ ...editedJob, dueDate: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <Label htmlFor="priority">Priority</Label>
                    <Select
                      value={editedJob.priority}
                      onValueChange={(value) =>
                        setEditedJob({ ...editedJob, priority: value as any })
                      }
                    >
                      <SelectTrigger id="priority">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="low">Low</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="urgent">Urgent</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Notes */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center space-x-2">
                  <FileText className="w-5 h-5" />
                  <span>Notes</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  value={editedJob.notes || ''}
                  onChange={(e) => setEditedJob({ ...editedJob, notes: e.target.value })}
                  placeholder="Add any special instructions or notes..."
                  rows={4}
                />
              </CardContent>
            </Card>
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            {/* Materials */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center space-x-2">
                  <Package className="w-5 h-5" />
                  <span>Materials Required</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {editedJob.materials && editedJob.materials.length > 0 ? (
                    editedJob.materials.map((material, index) => (
                      <div
                        key={index}
                        className="flex items-center space-x-2 p-2 bg-muted rounded-lg"
                      >
                        <div className="w-2 h-2 rounded-full bg-secondary"></div>
                        <span className="text-sm">{material}</span>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No materials specified</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Pricing Summary */}
            <Card className="bg-accent/10 border-accent/30">
              <CardHeader>
                <CardTitle className="text-lg flex items-center space-x-2">
                  <DollarSign className="w-5 h-5" />
                  <span>Pricing Summary</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Labor Hours</span>
                  <div className="flex items-center space-x-2">
                    <Clock className="w-4 h-4 text-muted-foreground" />
                    <Input
                      type="number"
                      value={editedJob.laborHours || 0}
                      onChange={(e) =>
                        setEditedJob({ ...editedJob, laborHours: parseFloat(e.target.value) })
                      }
                      className="w-20 text-right"
                    />
                  </div>
                </div>

                <div className="border-t border-border pt-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-muted-foreground">Estimated Price</span>
                    <div className="flex items-center space-x-2">
                      <span className="text-sm">$</span>
                      <Input
                        type="number"
                        value={editedJob.estimatedPrice}
                        onChange={(e) =>
                          setEditedJob({
                            ...editedJob,
                            estimatedPrice: parseFloat(e.target.value),
                          })
                        }
                        className="w-24 text-right"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-accent">
                    <span className="font-semibold">Total Price</span>
                    <span className="text-2xl font-semibold text-accent-foreground">
                      ${editedJob.estimatedPrice}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Attachments */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center space-x-2">
                  <Paperclip className="w-5 h-5" />
                  <span>Attachments</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Button variant="outline" className="w-full">
                  Upload Design Files
                </Button>
                {editedJob.attachments && editedJob.attachments.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {editedJob.attachments.map((attachment, index) => (
                      <div
                        key={index}
                        className="flex items-center space-x-2 p-2 bg-muted rounded-lg text-sm"
                      >
                        <Paperclip className="w-4 h-4" />
                        <span>{attachment}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end space-x-3 mt-6 pt-6 border-t border-border">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save Changes</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
