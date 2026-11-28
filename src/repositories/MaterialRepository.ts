import { BaseRepository } from './BaseRepository';
import type { Material, MaterialInput } from '../domain/types';

type Row = Omit<Material, 'active'> & { active: number };
const toMaterial = (r: Row): Material => ({ ...r, active: r.active === 1 });

export class MaterialRepository extends BaseRepository {
  create(m: MaterialInput): Material {
    const info = this.db.prepare(`INSERT INTO material (name, description, unitOfMeasure, currentUnitCost) VALUES (@name, @description, @unitOfMeasure, @currentUnitCost)`).run(m);
    return this.get(Number(info.lastInsertRowid))!;
  }
  update(id: number, m: MaterialInput): void {
    this.db.prepare(`UPDATE material SET name=@name, description=@description, unitOfMeasure=@unitOfMeasure, currentUnitCost=@currentUnitCost WHERE id=@id`).run({ ...m, id });
  }
  get(id: number): Material | null {
    const r = this.db.prepare('SELECT * FROM material WHERE id = ?').get(id) as Row | undefined;
    return r ? toMaterial(r) : null;
  }
  search(text = '', includeInactive = false): Material[] {
    const rows = this.db.prepare(`SELECT * FROM material WHERE (name LIKE @q ESCAPE '\\' OR description LIKE @q ESCAPE '\\')
      AND (@all = 1 OR active = 1) ORDER BY name COLLATE NOCASE LIMIT 500`).all({ q: this.like(text), all: includeInactive ? 1 : 0 }) as Row[];
    return rows.map(toMaterial);
  }
  setActive(id: number, active: boolean): void {
    this.db.prepare('UPDATE material SET active = ? WHERE id = ?').run(active ? 1 : 0, id);
  }
}
