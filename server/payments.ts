import { Store, type InvoiceRow } from './db.js';

export interface CreatedInvoice { providerId: string; bolt11?: string; expiresAt: number; data?: unknown }
export interface PaymentProvider {
  readonly mode: 'mock' | 'wos';
  create(id: string, now: number): Promise<CreatedInvoice>;
  settled(invoice: InvoiceRow): Promise<boolean>;
}
export class MockPayments implements PaymentProvider {
  readonly mode = 'mock' as const;
  constructor(private readonly store: Store) {}
  async create(id: string, now: number) { return { providerId: `mock-${id}`, expiresAt: now+300000 }; }
  async settled(invoice: InvoiceRow) {
    return !!await this.store.one('SELECT provider_id FROM mock_settlements WHERE provider_id=?', invoice.provider_id);
  }
}
