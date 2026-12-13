import Ajv2020 from 'ajv/dist/2020';
import schema from '../../../packages/contracts/schemas/world-pack.schema.json';
import type { WorldPack } from './types';

const ajv = new Ajv2020({ allErrors: true, strict: false });
const validate = ajv.compile(schema);

/** Rejects a World Pack that breaks the shared contract or places things outside the floor. */
export function parseWorldPack(input: unknown): WorldPack {
  if (!validate(input)) {
    throw new Error('Invalid World Pack: ' + ajv.errorsText(validate.errors, { separator: '; ' }));
  }
  const pack = input as unknown as WorldPack;
  const inside = (p: { x: number; z: number }) => p.x >= 0 && p.z >= 0 && p.x <= pack.size.w && p.z <= pack.size.d;
  for (const [name, p] of [['start', pack.start], ['site', pack.site], ...pack.taskPoints.map((t) => [t.label, t] as const)] as const) {
    if (!inside(p)) throw new Error(`Invalid World Pack: ${name} is outside the ${pack.size.w} x ${pack.size.d} m floor`);
  }
  for (const t of pack.taskPoints) {
    if (t.dwellS[0] > t.dwellS[1]) throw new Error(`Invalid World Pack: ${t.label} dwell range is reversed`);
  }
  return pack;
}
