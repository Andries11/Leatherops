import type { CustomerSnapshot, DocumentItem, SellerSettings } from '../domain/types';

export const parseJson = <T>(text: string | null): T | null => (text ? (JSON.parse(text) as T) : null);
export const toJson = (v: CustomerSnapshot | SellerSettings | null): string | null => (v ? JSON.stringify(v) : null);

export type ItemRow = DocumentItem;
