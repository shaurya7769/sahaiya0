import { describe, expect, it } from 'vitest';
import { SCENARIOS, buildScenario, matchRequirement } from '../src/scenarios/catalog';
import { checkScenario } from '../src/scenarios/checks';

describe('world instances', { timeout: 120000 }, () => {
  for (const kind of ['busy', 'cluttered', 'night'] as const) {
    it(`every world builds as "${kind}" and still passes every check`, () => {
      const t0 = Date.now();
      let added = 0;
      for (const s of SCENARIOS) {
        const p = buildScenario(s.id, kind, 2);
        const bad = checkScenario(p).filter((c) => !c.ok).map((c) => `${s.id}: ${c.name}`);
        expect(bad).toEqual([]);
        added += (p.scenario!.instance!.people + p.scenario!.instance!.clutter);
      }
      console.log(kind, 'items added', added, 'in', Date.now() - t0, 'ms');
      expect(added).toBeGreaterThan(SCENARIOS.length);
    });
  }
  it('matches a requirement to the right world', () => {
    expect(matchRequirement('clear tables in the college canteen')[0].info.id).toBe('campus-canteen');
    expect(matchRequirement('restock shelves in a kirana shop')[0].info.id).toBe('convenience-store');
    expect(matchRequirement('deliver parcels on the footpath')[0].info.id).toBe('footpath-delivery');
    expect(matchRequirement('hospital medicine delivery to patients')[0].info.id).toBe('hospital-ward');
  });
});
