import Decimal from 'decimal.js';

/**
 * Immutable fixed-precision money value (spec §2.3). Never uses binary floats.
 * Rounding is half-up to two decimals, applied by `toString()`/`round()`.
 */
export class Money {
  private static readonly D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
  private constructor(private readonly value: Decimal) {}

  static of(v: string | number | Money): Money {
    if (v instanceof Money) return v;
    const text = String(v).trim().replace(/\s/g, '').replace(',', '.');
    if (text === '' || !/^-?\d+(\.\d+)?$/.test(text)) throw new RangeError(`Invalid amount: "${v}"`);
    return new Money(new Money.D(text));
  }
  static zero(): Money { return new Money(new Money.D(0)); }

  plus(o: Money): Money { return new Money(this.value.plus(o.value)); }
  minus(o: Money): Money { return new Money(this.value.minus(o.value)); }
  /** Multiplies at full precision; rounding only happens in round()/toString(). */
  times(factor: string | number | Money): Money { return new Money(this.value.times(factor instanceof Money ? factor.value : factor)); }
  dividedBy(d: string | number): Money { return new Money(this.value.dividedBy(d)); }
  /** Rounds to 2 decimals (half-up). */
  round(): Money { return new Money(this.value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP)); }

  isNegative(): boolean { return this.value.isNegative() && !this.value.isZero(); }
  isZero(): boolean { return this.value.isZero(); }
  gt(o: Money): boolean { return this.value.gt(o.value); }
  lt(o: Money): boolean { return this.value.lt(o.value); }
  equals(o: Money): boolean { return this.value.equals(o.value); }

  /** Two-decimal canonical string, e.g. "4500.00". This is what is stored and sent over IPC. */
  toString(): string { return this.value.toFixed(2, Decimal.ROUND_HALF_UP); }
}
