import type { RunLanguage } from './copy';

export class RunRecords {
  language: RunLanguage = 'en';
  sound = true;
  best = 0;
  available = true;
  constructor(private readonly rulesVersion: 'block-run-1' | 'block-run-2' | 'block-run-3' | 'block-run-4' | 'block-run-5' | 'block-run-6' | 'block-run-7' | 'block-run-8' | 'block-hop-1' = 'block-run-8') {
    try {
      const saved = JSON.parse(localStorage.getItem(`mempool-panic:${rulesVersion}`) ?? 'null');
      const priorVersions = rulesVersion === 'block-run-8' ? [7,6,5] : rulesVersion === 'block-run-7' ? [6,5] : rulesVersion === 'block-run-6' ? [5] : [];
      const previous = priorVersions.map(version => JSON.parse(localStorage.getItem(`mempool-panic:block-run-${version}`) ?? 'null'));
      const shared = JSON.parse(localStorage.getItem('mempool-panic:arcade-prefs') ?? 'null');
      const prefs = shared ?? saved ?? previous.find(Boolean) ?? JSON.parse(localStorage.getItem('mempool-panic:block-run-4') ?? 'null') ?? JSON.parse(localStorage.getItem('mempool-panic:block-run-3') ?? 'null') ?? JSON.parse(localStorage.getItem('mempool-panic:block-run-2') ?? 'null') ?? JSON.parse(localStorage.getItem('mempool-panic:block-run-1') ?? 'null') ?? JSON.parse(localStorage.getItem('mempool-panic:panic-1') ?? 'null');
      if (prefs?.language === 'ja') this.language = 'ja';
      if (prefs?.sound === false) this.sound = false;
      for (const record of [saved,...previous]) if (Number.isSafeInteger(record?.best) && record.best >= 0) this.best = Math.max(this.best,record.best);
    } catch { this.available = false; }
  }
  save(): void {
    try {
      localStorage.setItem(`mempool-panic:${this.rulesVersion}`, JSON.stringify({ language: this.language, sound: this.sound, best: this.best }));
      localStorage.setItem('mempool-panic:arcade-prefs', JSON.stringify({ language: this.language, sound: this.sound }));
    }
    catch { this.available = false; }
  }
}
