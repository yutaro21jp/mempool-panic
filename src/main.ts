import '@fontsource/press-start-2p/latin-400.css';
import './tokens.css';
import './style.css';
import './flow/style.css';
const root = document.querySelector<HTMLDivElement>('#app')!;
const params = new URLSearchParams(location.search);
if (params.get('play') === '1' || params.get('prototype') === 'flow') {
  const { BlockRun } = await import('./flow/app');
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  new BlockRun(root, params.get('play') === '1' && navigation?.type !== 'reload');
} else {
  if (params.has('prototype')) history.replaceState(null, '', location.pathname);
  const { Landing } = await import('./flow/landing');
  new Landing(root);
}
