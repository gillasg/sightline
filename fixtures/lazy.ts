/**
 * App-facing fixture access: the opener (Soi 22) is bundled for an instant first
 * frame; every other preset is a lazy chunk fetched when it is picked.
 */
import type { Fixture } from './index';
import soi22 from './soi22.json';

export type LazyFixtureId = 'soi22' | 'narrow-soi' | 'corner-l' | 'soi26' | 'soi22-retail';

export const SOI22 = soi22 as unknown as Fixture;

const cache = new Map<LazyFixtureId, Promise<Fixture>>();

export function loadFixture(id: LazyFixtureId): Promise<Fixture> {
  if (id === 'soi22') return Promise.resolve(SOI22);
  let p = cache.get(id);
  if (!p) {
    const load =
      id === 'narrow-soi' ? import('./narrow-soi.json')
      : id === 'corner-l' ? import('./corner-l.json')
      : id === 'soi26' ? import('./soi26.json')
      : import('./soi22-retail.json');
    p = load.then((m) => m.default as unknown as Fixture);
    cache.set(id, p);
  }
  return p;
}
