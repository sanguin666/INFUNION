import { shouldSeedDemo } from './seed-demo-gate.js';

describe('shouldSeedDemo', () => {
  it('skips the demos in Railway production', () => {
    expect(shouldSeedDemo({ RAILWAY_ENVIRONMENT_NAME: 'production' })).toBe(false);
  });
  it('seeds them in staging and on local machines', () => {
    expect(shouldSeedDemo({ RAILWAY_ENVIRONMENT_NAME: 'staging' })).toBe(true);
    expect(shouldSeedDemo({})).toBe(true);
  });
  it('lets SEED_DEMO force either way', () => {
    expect(shouldSeedDemo({ RAILWAY_ENVIRONMENT_NAME: 'production', SEED_DEMO: 'on' })).toBe(true);
    expect(shouldSeedDemo({ RAILWAY_ENVIRONMENT_NAME: 'staging', SEED_DEMO: 'off' })).toBe(false);
  });
});
