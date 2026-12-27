import { describe, expect, it } from 'vitest';
import { SCENARIOS, buildScenario } from '../src/scenarios/catalog';
import { checkScenario } from '../src/scenarios/checks';
import { LIBRARY } from '../src/scenarios/plan';

describe('scenario catalogue', () => {
  for (const s of SCENARIOS) {
    it(`${s.title}: every check passes`, () => {
      const p = buildScenario(s.id);
      const checks = checkScenario(p);
      const failed = checks.filter((c) => !c.ok);
      if (failed.length || process.env.SHOW_CHECKS) console.log(s.id, '\n' + checks.map((c) => `  ${c.ok ? 'ok ' : 'BAD'} ${c.name}: ${c.detail}`).join('\n'));
      expect(failed).toEqual([]);
      // Only shareable NVIDIA assets are used
      for (const a of p.assets) expect(LIBRARY[a.id.replace('simready-', '')]?.license).toMatch(/CC-BY|CC0/);
    });
  }
});

describe('navigation map export', () => {
  it('writes a valid Nav2 map for every scenario', async () => {
    const { occupancyGrid, toPgm, mapYaml, waypointsYaml } = await import('../src/scenarios/maps');
    for (const s of SCENARIOS) {
      const p = buildScenario(s.id);
      const g = occupancyGrid(p);
      const pgm = toPgm(g);
      const header = new TextDecoder().decode(pgm.slice(0, 80));
      expect(header.startsWith('P5\n')).toBe(true);
      expect(header).toContain(`${g.width} ${g.height}\n255\n`);
      const occupied = g.occ.reduce((a, v) => a + v, 0) / g.occ.length;
      expect(occupied, s.id).toBeGreaterThan(0.02); // walls and furniture are on the map
      expect(occupied, s.id).toBeLessThan(0.6); // and there is floor to drive on
      const yaml = mapYaml(g);
      expect(yaml).toMatch(/^image: map\.pgm\nmode: trinary\nresolution: 0\.05\norigin: \[-?[\d.]+, -?[\d.]+, 0\.0\]/);
      const wp = waypointsYaml(p);
      expect((wp.match(/- name:/g) ?? []).length).toBe(p.scenario!.taskPoints.length);
    }
  });
});
