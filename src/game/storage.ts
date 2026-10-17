import { CURRENT_RULES_VERSION, LEGACY_RULES_VERSION, RIVALS_RULES_VERSION, RULES_VERSION } from '../core/config';
import { GUIDE_VERSION } from './practice';

interface SavedData {
  tutorialSeen: boolean;
  guideVersion: number;
  language: 'en' | 'ja';
  sound: boolean;
  runs: number;
  best: Record<string, number>;
  stages: Record<string, number>;
}

const defaults = (): SavedData => ({ tutorialSeen: false, guideVersion: 0, language: 'en', sound: true, runs: 0, best: {}, stages: {} });

export class LocalRecords {
  data = defaults();
  available = true;

  constructor(private readonly rulesVersion = CURRENT_RULES_VERSION) {
    try {
      const current = localStorage.getItem(`mempool-panic:${rulesVersion}`);
      const migrating = current === null && rulesVersion !== LEGACY_RULES_VERSION;
      const raw: unknown = JSON.parse((migrating ? localStorage.getItem(`mempool-panic:${RULES_VERSION}`) ?? localStorage.getItem(`mempool-panic:${RIVALS_RULES_VERSION}`) ?? localStorage.getItem(`mempool-panic:${LEGACY_RULES_VERSION}`) : current) ?? 'null');
      if (raw && typeof raw === 'object') {
        const saved = raw as Partial<SavedData>;
        const best: Record<string, number> = {};
        const stages: Record<string, number> = {};
        if (!migrating && saved.best && typeof saved.best === 'object') {
          for (const [day, value] of Object.entries(saved.best)) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isSafeInteger(value) && value >= 0) best[day] = value;
          }
        }
        if (!migrating && saved.stages && typeof saved.stages === 'object') {
          for (const [day, value] of Object.entries(saved.stages)) {
            if (best[day] !== undefined && Number.isSafeInteger(value) && value >= 0) stages[day] = value;
          }
        }
        this.data = {
          tutorialSeen: saved.tutorialSeen === true,
          guideVersion: !migrating && saved.guideVersion === GUIDE_VERSION ? GUIDE_VERSION : 0,
          language: saved.language === 'ja' ? 'ja' : 'en',
          sound: saved.sound !== false,
          runs: !migrating && typeof saved.runs === 'number' && Number.isSafeInteger(saved.runs) && saved.runs >= 0 ? saved.runs : 0,
          best, stages,
        };
      }
    } catch { this.available = false; }
  }

  save(): void {
    try { localStorage.setItem(`mempool-panic:${this.rulesVersion}`, JSON.stringify(this.data)); }
    catch { this.available = false; }
  }

  best(date: string): number { return this.data.best[date] ?? 0; }
  bestStage(date: string): number { return this.data.stages[date] ?? 0; }

  record(date: string, score: number, stages = 0): { previous: number; isBest: boolean } {
    const previous = this.best(date);
    const previousStages = this.bestStage(date);
    const isBest = stages > previousStages || (stages === previousStages && score > previous);
    if (isBest || this.data.best[date] === undefined) {
      this.data.best[date] = score; this.data.stages[date] = stages;
    }
    this.data.runs++;
    this.save();
    return { previous, isBest };
  }
}
