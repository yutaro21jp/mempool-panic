import {defineConfig,loadEnv} from 'vite';
import {localScores} from './dev/api-plugin';
import {socialMeta,siteOrigin} from './dev/social-meta';
export default defineConfig(({command,mode})=>{
  const env={...process.env,...loadEnv(mode,process.cwd(),'')} as Record<string,string>;
  const origin=siteOrigin(env.SITE_URL || env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL);
  return {
    define:{'import.meta.env.VITE_SITE_URL':JSON.stringify(origin ?? '')},
    plugins:[socialMeta(env),...(command==='serve' && mode!=='test'?[localScores(mode==='lightning')]:[])],
    server:{host:'0.0.0.0'},
  };
});
