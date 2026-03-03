import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Input } from './ui/input';
import { PriorityBadge } from './PriorityBadge';
import { StatusBadge } from './StatusBadge';

/**
 * Design System Guide Component
 * Showcases the LeatherOps design system with all UI components and patterns
 * This component demonstrates:
 * - Color palette (warm earthy tones inspired by leather)
 * - Typography scale
 * - Component library
 * - Spacing system (8px grid)
 * - Interactive states
 */
export function DesignSystemGuide() {
  return (
    <div className="p-8 space-y-8 max-w-6xl mx-auto">
      <div>
        <h1 className="text-4xl font-semibold text-foreground mb-2">
          LeatherOps Design System
        </h1>
        <p className="text-muted-foreground">
          A warm, earthy design system for leather goods manufacturing
        </p>
      </div>

      {/* Color Palette */}
      <Card>
        <CardHeader>
          <CardTitle>Color Palette</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div>
            <h3 className="text-sm font-semibold mb-3 text-muted-foreground">Primary Colors</h3>
            <div className="grid grid-cols-5 gap-4">
              <div>
                <div className="w-full h-20 rounded-lg bg-primary mb-2"></div>
                <div className="text-xs font-medium">Primary</div>
                <div className="text-xs text-muted-foreground">#5d4037</div>
              </div>
              <div>
                <div className="w-full h-20 rounded-lg bg-secondary mb-2"></div>
                <div className="text-xs font-medium">Secondary (Tan)</div>
                <div className="text-xs text-muted-foreground">#d4a574</div>
              </div>
              <div>
                <div className="w-full h-20 rounded-lg bg-accent mb-2"></div>
                <div className="text-xs font-medium">Accent (Green)</div>
                <div className="text-xs text-muted-foreground">#9caf88</div>
              </div>
              <div>
                <div className="w-full h-20 rounded-lg bg-muted mb-2 border border-border"></div>
                <div className="text-xs font-medium">Muted (Cream)</div>
                <div className="text-xs text-muted-foreground">#f5f1ed</div>
              </div>
              <div>
                <div className="w-full h-20 rounded-lg bg-destructive mb-2"></div>
                <div className="text-xs font-medium">Destructive</div>
                <div className="text-xs text-muted-foreground">#c84545</div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Typography */}
      <Card>
        <CardHeader>
          <CardTitle>Typography</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h1>Heading 1 - Main Page Titles</h1>
          </div>
          <div>
            <h2>Heading 2 - Section Headers</h2>
          </div>
          <div>
            <h3>Heading 3 - Card Titles</h3>
          </div>
          <div>
            <h4>Heading 4 - Small Headings</h4>
          </div>
          <div>
            <p className="text-base">
              Body Text - Inter font family, 16px base size, designed for readability
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">
              Small Text - Used for metadata and secondary information
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Buttons */}
      <Card>
        <CardHeader>
          <CardTitle>Buttons</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center space-x-3">
            <Button>Primary Button</Button>
            <Button variant="secondary">Secondary Button</Button>
            <Button variant="outline">Outline Button</Button>
            <Button variant="ghost">Ghost Button</Button>
            <Button variant="destructive">Destructive</Button>
          </div>
          <div className="flex items-center space-x-3">
            <Button size="sm">Small</Button>
            <Button>Default</Button>
            <Button size="lg">Large</Button>
          </div>
          <div className="flex items-center space-x-3">
            <Button disabled>Disabled State</Button>
          </div>
        </CardContent>
      </Card>

      {/* Badges & Status */}
      <Card>
        <CardHeader>
          <CardTitle>Badges & Status Indicators</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <h4 className="text-sm font-semibold mb-3">Priority Badges</h4>
            <div className="flex items-center space-x-3">
              <PriorityBadge priority="low" />
              <PriorityBadge priority="medium" />
              <PriorityBadge priority="high" />
              <PriorityBadge priority="urgent" />
            </div>
          </div>
          <div>
            <h4 className="text-sm font-semibold mb-3">Status Badges</h4>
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
            <h4 className="text-sm font-semibold mb-3">Generic Badges</h4>
            <div className="flex items-center space-x-3">
              <Badge>Default</Badge>
              <Badge variant="secondary">Secondary</Badge>
              <Badge variant="outline">Outline</Badge>
              <Badge variant="destructive">Destructive</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Form Elements */}
      <Card>
        <CardHeader>
          <CardTitle>Form Elements</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-md space-y-3">
            <Input placeholder="Default input" />
            <Input placeholder="Disabled input" disabled />
            <Input type="search" placeholder="Search input" />
            <Input type="number" placeholder="Number input" />
          </div>
        </CardContent>
      </Card>

      {/* Spacing System */}
      <Card>
        <CardHeader>
          <CardTitle>Spacing System (8px Grid)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <div className="flex items-center space-x-4">
              <div className="w-16 text-sm text-muted-foreground">8px (2)</div>
              <div className="h-2 bg-secondary rounded" style={{ width: '8px' }}></div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="w-16 text-sm text-muted-foreground">16px (4)</div>
              <div className="h-2 bg-secondary rounded" style={{ width: '16px' }}></div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="w-16 text-sm text-muted-foreground">24px (6)</div>
              <div className="h-2 bg-secondary rounded" style={{ width: '24px' }}></div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="w-16 text-sm text-muted-foreground">32px (8)</div>
              <div className="h-2 bg-secondary rounded" style={{ width: '32px' }}></div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="w-16 text-sm text-muted-foreground">48px (12)</div>
              <div className="h-2 bg-secondary rounded" style={{ width: '48px' }}></div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Border Radius */}
      <Card>
        <CardHeader>
          <CardTitle>Border Radius</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-4">
            <div className="w-20 h-20 bg-secondary rounded-sm flex items-center justify-center text-xs">
              sm
            </div>
            <div className="w-20 h-20 bg-secondary rounded-md flex items-center justify-center text-xs">
              md
            </div>
            <div className="w-20 h-20 bg-secondary rounded-lg flex items-center justify-center text-xs">
              lg (12px)
            </div>
            <div className="w-20 h-20 bg-secondary rounded-xl flex items-center justify-center text-xs">
              xl
            </div>
            <div className="w-20 h-20 bg-secondary rounded-full flex items-center justify-center text-xs">
              full
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
