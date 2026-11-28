import { BaseRepository } from './BaseRepository';
import type { Customer, CustomerInput } from '../domain/types';

type Row = Omit<Customer, 'active'> & { active: number };
const toCustomer = (r: Row): Customer => ({ ...r, active: r.active === 1 });

export class CustomerRepository extends BaseRepository {
  create(c: CustomerInput): Customer {
    const now = this.now();
    const info = this.db.prepare(`INSERT INTO customer (name, companyName, phone, email, billingAddress, shippingAddress, active, createdDate, updatedDate)
      VALUES (@name, @companyName, @phone, @email, @billingAddress, @shippingAddress, 1, @now, @now)`).run({ ...c, now });
    return this.get(Number(info.lastInsertRowid))!;
  }
  update(id: number, c: CustomerInput): void {
    this.db.prepare(`UPDATE customer SET name=@name, companyName=@companyName, phone=@phone, email=@email,
      billingAddress=@billingAddress, shippingAddress=@shippingAddress, updatedDate=@now WHERE id=@id`).run({ ...c, id, now: this.now() });
  }
  get(id: number): Customer | null {
    const r = this.db.prepare('SELECT * FROM customer WHERE id = ?').get(id) as Row | undefined;
    return r ? toCustomer(r) : null;
  }
  search(text = '', includeInactive = false): Customer[] {
    const rows = this.db.prepare(`SELECT * FROM customer WHERE (name LIKE @q ESCAPE '\\' OR companyName LIKE @q ESCAPE '\\' OR email LIKE @q ESCAPE '\\' OR phone LIKE @q ESCAPE '\\')
      AND (@all = 1 OR active = 1) ORDER BY name COLLATE NOCASE LIMIT 500`).all({ q: this.like(text), all: includeInactive ? 1 : 0 }) as Row[];
    return rows.map(toCustomer);
  }
  setActive(id: number, active: boolean): void {
    this.db.prepare('UPDATE customer SET active = ?, updatedDate = ? WHERE id = ?').run(active ? 1 : 0, this.now(), id);
  }
}
