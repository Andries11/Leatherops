import { QuoteRepository } from '../repositories/QuoteRepository';
import { InvoiceRepository } from '../repositories/InvoiceRepository';
import type { Invoice, Quote } from '../domain/types';

export interface DashboardData {
  quoteCounts: Record<string, number>;
  invoiceCounts: Record<string, number>;
  recentQuotes: Quote[];
  recentInvoices: Invoice[];
}

export class DashboardService {
  constructor(private readonly quotes: QuoteRepository, private readonly invoices: InvoiceRepository) {}

  load(): DashboardData {
    return {
      quoteCounts: this.quotes.countByStatus(),
      invoiceCounts: this.invoices.countByStatus(),
      recentQuotes: this.quotes.search().slice(0, 5),
      recentInvoices: this.invoices.search().slice(0, 5),
    };
  }
}
