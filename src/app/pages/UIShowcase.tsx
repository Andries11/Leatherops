import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { PriorityBadge } from '../components/PriorityBadge';
import { StatusBadge } from '../components/StatusBadge';
import { JobCardSkeleton } from '../components/skeletons/JobCardSkeleton';
import { EmptyState } from '../components/EmptyState';
import { Package } from 'lucide-react';
import { toast } from 'sonner';

/**
 * UI Showcase Page
 * Demonstrates all UI states and interactions:
 * - Hover states
 * - Active states
 * - Disabled states
 * - Loading states
 * - Empty states
 * - Toast notifications
 */
export function UIShowcase() {
  const [isLoading, setIsLoading] = useState(false);

  const showToasts = () => {
    toast.success('Success!', { description: 'Operation completed successfully' });
    setTimeout(() => {
      toast.error('Error!', { description: 'Something went wrong' });
    }, 500);
    setTimeout(() => {
      toast.info('Info', { description: 'This is an informational message' });
    }, 1000);
  };

  return (
    <div className="p-8 space-y-8">
      <div>
        <h1 className="text-3xl font-semibold text-foreground mb-2">UI Showcase</h1>
        <p className="text-muted-foreground">
          Complete demonstration of all UI states and interactive elements
        </p>
      </div>

      {/* Button States */}
      <Card>
        <CardHeader>
          <CardTitle>Button States & Variants</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground">
              Hover States (Hover over buttons to see effects)
            </h3>
            <div className="flex flex-wrap gap-3">
              <Button>Hover Me - Primary</Button>
              <Button variant="secondary">Hover Me - Secondary</Button>
              <Button variant="outline">Hover Me - Outline</Button>
              <Button variant="ghost">Hover Me - Ghost</Button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground">
              Active States (Click and hold)
            </h3>
            <div className="flex flex-wrap gap-3">
              <Button>Click and Hold</Button>
              <Button variant="secondary">Click and Hold</Button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground">
              Disabled States
            </h3>
            <div className="flex flex-wrap gap-3">
              <Button disabled>Disabled Primary</Button>
              <Button variant="secondary" disabled>
                Disabled Secondary
              </Button>
              <Button variant="outline" disabled>
                Disabled Outline
              </Button>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground">
              Loading State
            </h3>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => {
                  setIsLoading(true);
                  setTimeout(() => setIsLoading(false), 2000);
                }}
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin mr-2"></div>
                    Loading...
                  </>
                ) : (
                  'Click to Load'
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Card Hover States */}
      <Card>
        <CardHeader>
          <CardTitle>Card Hover Effects</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <Card className="hover:shadow-lg transition-shadow cursor-pointer">
              <CardContent className="pt-6">
                <div className="text-center">
                  <Package className="w-12 h-12 mx-auto mb-3 text-primary" />
                  <h3 className="font-semibold mb-1">Hover Me</h3>
                  <p className="text-sm text-muted-foreground">Shadow increases</p>
                </div>
              </CardContent>
            </Card>

            <Card className="hover:scale-105 transition-transform cursor-pointer">
              <CardContent className="pt-6">
                <div className="text-center">
                  <Package className="w-12 h-12 mx-auto mb-3 text-secondary" />
                  <h3 className="font-semibold mb-1">Hover Me</h3>
                  <p className="text-sm text-muted-foreground">Scales up</p>
                </div>
              </CardContent>
            </Card>

            <Card className="hover:border-accent transition-colors cursor-pointer border-2 border-transparent">
              <CardContent className="pt-6">
                <div className="text-center">
                  <Package className="w-12 h-12 mx-auto mb-3 text-accent" />
                  <h3 className="font-semibold mb-1">Hover Me</h3>
                  <p className="text-sm text-muted-foreground">Border appears</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>

      {/* Input States */}
      <Card>
        <CardHeader>
          <CardTitle>Input Field States</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-md space-y-3">
            <Input placeholder="Normal input (hover to see border)" />
            <Input placeholder="Focus me to see ring" />
            <Input placeholder="Disabled input" disabled />
            <Input type="search" placeholder="Search input with icon styling" />
            <Input className="border-destructive" placeholder="Error state" />
          </div>
        </CardContent>
      </Card>

      {/* Badge Hover States */}
      <Card>
        <CardHeader>
          <CardTitle>Badge States (All with hover effects)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground">
              Priority Badges
            </h3>
            <div className="flex flex-wrap gap-3">
              <PriorityBadge priority="low" />
              <PriorityBadge priority="medium" />
              <PriorityBadge priority="high" />
              <PriorityBadge priority="urgent" />
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground">
              Status Badges
            </h3>
            <div className="flex flex-wrap gap-3">
              <StatusBadge status="new" />
              <StatusBadge status="design" />
              <StatusBadge status="cutting" />
              <StatusBadge status="stitching" />
              <StatusBadge status="quality-check" />
              <StatusBadge status="completed" />
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground">
              Generic Badges
            </h3>
            <div className="flex flex-wrap gap-3">
              <Badge>Default</Badge>
              <Badge variant="secondary">Secondary</Badge>
              <Badge variant="outline">Outline</Badge>
              <Badge variant="destructive">Destructive</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Loading States */}
      <Card>
        <CardHeader>
          <CardTitle>Loading Skeleton States</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <JobCardSkeleton />
            <JobCardSkeleton />
            <JobCardSkeleton />
          </div>
        </CardContent>
      </Card>

      {/* Empty States */}
      <Card>
        <CardHeader>
          <CardTitle>Empty State Component</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={Package}
            title="No items found"
            description="Try adjusting your filters or create a new item to get started."
            actionLabel="Create New Item"
            onAction={() => toast.info('Action clicked!')}
          />
        </CardContent>
      </Card>

      {/* Toast Notifications */}
      <Card>
        <CardHeader>
          <CardTitle>Toast Notifications</CardTitle>
        </CardHeader>
        <CardContent>
          <Button onClick={showToasts}>Show All Toast Types</Button>
          <p className="text-sm text-muted-foreground mt-3">
            Click to see success, error, and info toasts
          </p>
        </CardContent>
      </Card>

      {/* Interactive List */}
      <Card>
        <CardHeader>
          <CardTitle>Interactive List Items</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="p-4 bg-muted rounded-lg hover:bg-muted/70 transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-medium group-hover:text-primary transition-colors">
                    Item {i} - Hover to see effect
                  </h4>
                  <p className="text-sm text-muted-foreground">
                    Background color changes on hover
                  </p>
                </div>
                <Badge variant="outline">Hover me</Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Focus States */}
      <Card>
        <CardHeader>
          <CardTitle>Focus States (Tab through elements)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 max-w-md">
            <Button className="w-full">Tab to me first</Button>
            <Input placeholder="Then tab to me" />
            <Button variant="secondary" className="w-full">
              Then to me
            </Button>
            <Input placeholder="And finally here" />
          </div>
          <p className="text-sm text-muted-foreground mt-4">
            Use the Tab key to navigate and see the focus ring styles
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
