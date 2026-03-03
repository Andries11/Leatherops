import { useState } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../ui/sheet';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import { Card, CardContent } from '../ui/card';
import { mockMaterials } from '../../data/mockData';
import { Calculator, DollarSign, Package, Clock, TrendingUp } from 'lucide-react';
import { toast } from 'sonner';

interface PricingCalculatorDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PricingCalculatorDrawer({ open, onOpenChange }: PricingCalculatorDrawerProps) {
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [materialQuantity, setMaterialQuantity] = useState(0);
  const [laborHours, setLaborHours] = useState(0);
  const [hourlyRate, setHourlyRate] = useState(25);
  const [overheadPercentage, setOverheadPercentage] = useState(15);
  const [profitMargin, setProfitMargin] = useState(30);

  const material = mockMaterials.find((m) => m.id === selectedMaterial);
  const materialCost = material ? material.costPerUnit * materialQuantity : 0;
  const laborCost = laborHours * hourlyRate;
  const subtotal = materialCost + laborCost;
  const overhead = subtotal * (overheadPercentage / 100);
  const costBeforeProfit = subtotal + overhead;
  const profit = costBeforeProfit * (profitMargin / 100);
  const finalPrice = costBeforeProfit + profit;

  const handleSaveToJob = () => {
    toast.success('Price calculation saved!', {
      description: `Final price: $${finalPrice.toFixed(2)}`,
    });
  };

  const handleReset = () => {
    setSelectedMaterial('');
    setMaterialQuantity(0);
    setLaborHours(0);
    setHourlyRate(25);
    setOverheadPercentage(15);
    setProfitMargin(30);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[500px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center space-x-2">
            <Calculator className="w-5 h-5" />
            <span>Pricing Calculator</span>
          </SheetTitle>
          <SheetDescription>
            Calculate accurate pricing for your leather goods projects
          </SheetDescription>
        </SheetHeader>

        <div className="mt-8 space-y-6">
          {/* Material Selection */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2 text-sm font-semibold text-foreground">
              <Package className="w-4 h-4" />
              <span>Material Costs</span>
            </div>

            <div className="space-y-3">
              <div>
                <Label htmlFor="material">Material Type</Label>
                <Select value={selectedMaterial} onValueChange={setSelectedMaterial}>
                  <SelectTrigger id="material">
                    <SelectValue placeholder="Select material..." />
                  </SelectTrigger>
                  <SelectContent>
                    {mockMaterials.map((mat) => (
                      <SelectItem key={mat.id} value={mat.id}>
                        {mat.name} (${mat.costPerUnit}/{mat.unit})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="quantity">
                  Quantity {material && `(${material.unit})`}
                </Label>
                <Input
                  id="quantity"
                  type="number"
                  min="0"
                  step="0.1"
                  value={materialQuantity}
                  onChange={(e) => setMaterialQuantity(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                />
              </div>

              {material && (
                <div className="p-3 bg-muted rounded-lg">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Material Cost</span>
                    <span className="font-semibold">${materialCost.toFixed(2)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Labor Costs */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2 text-sm font-semibold text-foreground">
              <Clock className="w-4 h-4" />
              <span>Labor Costs</span>
            </div>

            <div className="space-y-3">
              <div>
                <Label htmlFor="laborHours">Labor Hours</Label>
                <Input
                  id="laborHours"
                  type="number"
                  min="0"
                  step="0.5"
                  value={laborHours}
                  onChange={(e) => setLaborHours(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                />
              </div>

              <div>
                <Label htmlFor="hourlyRate">Hourly Rate ($)</Label>
                <Input
                  id="hourlyRate"
                  type="number"
                  min="0"
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(parseFloat(e.target.value) || 0)}
                />
              </div>

              <div className="p-3 bg-muted rounded-lg">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Labor Cost</span>
                  <span className="font-semibold">${laborCost.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Overhead & Profit */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2 text-sm font-semibold text-foreground">
              <TrendingUp className="w-4 h-4" />
              <span>Overhead & Profit</span>
            </div>

            <div className="space-y-3">
              <div>
                <Label htmlFor="overhead">Overhead (%)</Label>
                <Input
                  id="overhead"
                  type="number"
                  min="0"
                  max="100"
                  value={overheadPercentage}
                  onChange={(e) => setOverheadPercentage(parseFloat(e.target.value) || 0)}
                />
              </div>

              <div>
                <Label htmlFor="profit">Profit Margin (%)</Label>
                <Input
                  id="profit"
                  type="number"
                  min="0"
                  max="100"
                  value={profitMargin}
                  onChange={(e) => setProfitMargin(parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          {/* Calculation Summary */}
          <Card className="bg-accent/10 border-accent/30">
            <CardContent className="pt-6 space-y-3">
              <div className="flex items-center space-x-2 text-sm font-semibold text-foreground mb-4">
                <DollarSign className="w-4 h-4" />
                <span>Price Breakdown</span>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Material Cost</span>
                  <span>${materialCost.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Labor Cost</span>
                  <span>${laborCost.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span>${subtotal.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Overhead ({overheadPercentage}%)
                  </span>
                  <span>${overhead.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Profit ({profitMargin}%)
                  </span>
                  <span>${profit.toFixed(2)}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-accent">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Final Price</span>
                  <span className="text-2xl font-semibold text-accent-foreground">
                    ${finalPrice.toFixed(2)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Actions */}
          <div className="flex flex-col space-y-2 pt-4">
            <Button onClick={handleSaveToJob} className="w-full">
              Save to Job
            </Button>
            <Button onClick={handleReset} variant="outline" className="w-full">
              Reset Calculator
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
