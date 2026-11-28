import { MaterialRepository } from '../repositories/MaterialRepository';
import { NotFoundError } from '../domain/errors';
import { Validators } from './Validators';
import type { Material, MaterialInput } from '../domain/types';

export class MaterialService {
  constructor(private readonly repo: MaterialRepository) {}

  create(input: MaterialInput): Material { return this.repo.create(this.clean(input)); }
  update(id: number, input: MaterialInput): Material { this.get(id); this.repo.update(id, this.clean(input)); return this.get(id); }
  get(id: number): Material { const m = this.repo.get(id); if (!m) throw new NotFoundError('Material', id); return m; }
  search(text = '', includeInactive = false): Material[] { return this.repo.search(text, includeInactive); }
  deactivate(id: number): void { this.get(id); this.repo.setActive(id, false); }
  reactivate(id: number): void { this.get(id); this.repo.setActive(id, true); }

  private clean(i: MaterialInput): MaterialInput {
    return {
      name: Validators.required(i.name, 'Material name'), description: (i.description ?? '').trim(),
      unitOfMeasure: (i.unitOfMeasure ?? '').trim() || 'unit', currentUnitCost: Validators.amount(i.currentUnitCost, 'Unit cost'),
    };
  }
}
