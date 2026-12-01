/**
 * Demo communities stay out of production (Seb, 1 Dec 2026): they were
 * test communities and Google started listing them. The seed runs on every
 * Railway deploy, so it would put them back. Production gets the schema
 * sync only; staging, dev and local machines keep every demo. SEED_DEMO=on
 * forces the demos, SEED_DEMO=off skips them anywhere.
 */
export function shouldSeedDemo(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = (env.SEED_DEMO ?? '').trim().toLowerCase();
  if (flag === 'on') return true;
  if (flag === 'off') return false;
  return (env.RAILWAY_ENVIRONMENT_NAME ?? '').trim().toLowerCase() !== 'production';
}
