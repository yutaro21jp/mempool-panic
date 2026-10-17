import { en, type Messages } from './en';
import { ja } from './ja';
export type Language = 'en' | 'ja';
let language: Language = 'en';
export const getLanguage = (): Language => language;
export const text = (): Messages => language === 'ja' ? ja : en;
export function setLanguage(value: Language): void {
  language = value;
  if (typeof document !== 'undefined') document.documentElement.lang = value;
}
