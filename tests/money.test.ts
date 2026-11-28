import { describe, expect, it } from 'vitest';
import { QuoteCalculator } from '../src/domain/QuoteCalculator';
import { Money } from '../src/domain/Money';
import { MoneyFormatter } from '../src/domain/MoneyFormatter';
import { ValidationError } from '../src/domain/errors';

const calc = new QuoteCalculator();
const one = (qty: string, price: string) => [{ quantity: qty, unitPrice: price }];

describe('money calculations (spec §5)', () => {
  it('10 x R450 = R4,500', () => {
    const t = calc.calculate(one('10', '450'), { type: 'NONE', value: '0' });
    expect(t).toMatchObject({ subtotal: '4500.00', discountAmount: '0.00', finalTotal: '4500.00' });
  });
  it('R10,000 less 10% = R9,000', () => {
    expect(calc.calculate(one('1', '10000'), { type: 'PERCENT', value: '10' }).finalTotal).toBe('9000.00');
  });
  it('R10,000 less R1,000 = R9,000', () => {
    expect(calc.calculate(one('1', '10000'), { type: 'FIXED', value: '1000' }).finalTotal).toBe('9000.00');
  });
  it('sums several lines', () => {
    const t = calc.calculate([{ quantity: '2', unitPrice: '99.99' }, { quantity: '3', unitPrice: '10' }], { type: 'NONE', value: '' });
    expect(t.lineTotals).toEqual(['199.98', '30.00']);
    expect(t.subtotal).toBe('229.98');
  });
  it('avoids binary float error (0.1 + 0.2)', () => {
    expect(Money.of('0.1').plus(Money.of('0.2')).toString()).toBe('0.30');
  });
  it('rounds half-up to two decimals', () => {
    expect(calc.calculate(one('1', '0.005'), { type: 'NONE', value: '0' }).subtotal).toBe('0.01');
    expect(calc.calculate(one('3', '3.333'), { type: 'NONE', value: '0' }).subtotal).toBe('10.00');
  });
  it('supports fractional quantities', () => {
    expect(calc.calculate(one('2.5', '100'), { type: 'NONE', value: '0' }).subtotal).toBe('250.00');
  });
  it.each([
    ['zero quantity', () => calc.calculate(one('0', '10'), { type: 'NONE', value: '0' })],
    ['negative quantity', () => calc.calculate(one('-1', '10'), { type: 'NONE', value: '0' })],
    ['negative price', () => calc.calculate(one('1', '-10'), { type: 'NONE', value: '0' })],
    ['negative discount', () => calc.calculate(one('1', '100'), { type: 'FIXED', value: '-5' })],
    ['percentage over 100', () => calc.calculate(one('1', '100'), { type: 'PERCENT', value: '101' })],
    ['fixed discount above subtotal', () => calc.calculate(one('1', '100'), { type: 'FIXED', value: '100.01' })],
    ['non-numeric price', () => calc.calculate(one('1', 'abc'), { type: 'NONE', value: '0' })],
  ])('rejects %s', (_n, fn) => { expect(fn).toThrow(ValidationError); });

  it('allows a 100% discount (total zero) but never below zero', () => {
    expect(calc.calculate(one('1', '100'), { type: 'PERCENT', value: '100' }).finalTotal).toBe('0.00');
  });
  it('balance due = final total - payment made, validated', () => {
    expect(calc.balanceDue('4500.00', '1000')).toBe('3500.00');
    expect(() => calc.balanceDue('100', '-1')).toThrow(ValidationError);
    expect(() => calc.balanceDue('100', '100.01')).toThrow(ValidationError);
  });
  it('formats ZAR for display', () => {
    expect(new MoneyFormatter('ZAR').format('4500')).toBe('R4,500.00');
    expect(new MoneyFormatter('ZAR').format('1234567.5')).toBe('R1,234,567.50');
  });
});
