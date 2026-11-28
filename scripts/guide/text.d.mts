export interface GuideNote { kind: 'tip' | 'note' | 'warning'; text: string }
export interface GuideFigureText { title: string; summary: string; marks: string[]; notes?: GuideNote[] }
export interface GuideText { lang: string; title: string; subtitle: string; figures: Record<string, GuideFigureText> }
declare const text: GuideText;
export default text;
