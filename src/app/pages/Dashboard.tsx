import { Plus, TrendingUp, Clock, DollarSign, Package } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { revenueData, mockJobs } from '../data/mockData';
import { useState } from 'react';
import { AddJobModal } from '../components/modals/AddJobModal';

export function Dashboard() {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Calculate stats
  const activeJobs = mockJobs.filter((job) => job.status !== 'completed').length;
  const totalRevenue = mockJobs
    .filter((job) => job.status === 'completed')
    .reduce((sum, job) => sum + job.estimatedPrice, 0);
  
  const currentDate = new Date('2026-03-03');
  const jobsDueThisWeek = mockJobs.filter((job) => {
    const dueDate = new Date(job.dueDate);
    const daysDiff = Math.floor((dueDate.getTime() - currentDate.getTime()) / (1000 * 60 * 60 * 24));
    return daysDiff >= 0 && daysDiff <= 7 && job.status !== 'completed';
  }).length;

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-semibold text-foreground mb-2">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back! Here's what's happening with your leather goods production.
          </p>
        </div>
        <Button onClick={() => setIsAddModalOpen(true)} className="space-x-2">
          <Plus className="w-4 h-4" />
          <span>New Job</span>
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <Card className="shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Jobs
            </CardTitle>
            <Package className="w-5 h-5 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold text-foreground">{activeJobs}</div>
            <p className="text-xs text-muted-foreground mt-1">Currently in production</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Revenue This Month
            </CardTitle>
            <DollarSign className="w-5 h-5 text-accent" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold text-foreground">${totalRevenue}</div>
            <p className="text-xs text-accent flex items-center gap-1 mt-1">
              <TrendingUp className="w-3 h-3" />
              <span>+12.5% from last month</span>
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Jobs Due This Week
            </CardTitle>
            <Clock className="w-5 h-5 text-secondary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold text-foreground">{jobsDueThisWeek}</div>
            <p className="text-xs text-muted-foreground mt-1">Requires attention</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Avg. Job Value
            </CardTitle>
            <TrendingUp className="w-5 h-5 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold text-foreground">
              ${Math.round(mockJobs.reduce((sum, job) => sum + job.estimatedPrice, 0) / mockJobs.length)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Per completed job</p>
          </CardContent>
        </Card>
      </div>

      {/* Revenue Chart */}
      <Card className="mb-8 shadow-sm">
        <CardHeader>
          <CardTitle>Revenue Trend</CardTitle>
          <p className="text-sm text-muted-foreground">Last 6 months performance</p>
        </CardHeader>
        <CardContent>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={revenueData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                <XAxis
                  dataKey="month"
                  stroke="#8b7355"
                  style={{ fontSize: '12px' }}
                />
                <YAxis
                  stroke="#8b7355"
                  style={{ fontSize: '12px' }}
                  tickFormatter={(value) => `$${value}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    border: '1px solid rgba(93, 64, 55, 0.15)',
                    borderRadius: '12px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                  }}
                  formatter={(value) => [`$${value}`, 'Revenue']}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#d4a574"
                  strokeWidth={3}
                  dot={{ fill: '#d4a574', r: 6 }}
                  activeDot={{ r: 8 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Recent Jobs */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Recent Jobs</CardTitle>
          <p className="text-sm text-muted-foreground">Latest production orders</p>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {mockJobs.slice(0, 5).map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between p-4 bg-muted rounded-lg hover:bg-muted/70 transition-colors"
              >
                <div className="flex items-center space-x-4">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Package className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h4 className="font-medium text-foreground">{job.clientName}</h4>
                    <p className="text-sm text-muted-foreground">
                      {job.productType} • Due {new Date(job.dueDate).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-foreground">${job.estimatedPrice}</div>
                  <div className="text-xs text-muted-foreground capitalize">{job.status.replace('-', ' ')}</div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <AddJobModal open={isAddModalOpen} onOpenChange={setIsAddModalOpen} />
    </div>
  );
}
