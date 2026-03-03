export type JobStatus = 'new' | 'design' | 'cutting' | 'stitching' | 'quality-check' | 'completed';
export type ProductType = 'Wallet' | 'Belt' | 'Bag' | 'Custom';
export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export interface Job {
  id: string;
  clientName: string;
  productType: ProductType;
  dueDate: string;
  priority: Priority;
  estimatedPrice: number;
  status: JobStatus;
  materials?: string[];
  laborHours?: number;
  notes?: string;
  attachments?: string[];
  createdDate: string;
}

export interface Material {
  id: string;
  name: string;
  costPerUnit: number;
  unit: string;
  inStock: number;
}

export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string;
  company?: string;
  totalOrders: number;
  totalRevenue: number;
}

export interface PricingCalculation {
  materialCost: number;
  laborCost: number;
  overhead: number;
  subtotal: number;
  profitMargin: number;
  finalPrice: number;
}
