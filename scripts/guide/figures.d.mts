export interface GuideMark { sel: string; nth?: number }
export interface GuideFigure {
  id: string; route: string; covers: string[]; size: [number, number]; marks: GuideMark[];
  setup?: string; region?: 'auto' | [number, number];
}
export const FIGURES: GuideFigure[];
