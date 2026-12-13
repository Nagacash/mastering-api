import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DICT, translator } from '@/lib/i18n';
import { PACKS } from '@/lib/packs';
import { LOUDNESS, MACRO_INFO, PRESETS } from '@/lib/presets';
import { ERROR_TABLE } from '@/lib/snippets';

test('every preset, knob, pack and error row has German and French text', () => {
  const keys = [
    ...PRESETS.flatMap((p) => [p.name, p.description]),
    ...LOUDNESS.flatMap((l) => [l.label, l.use]),
    ...Object.values(MACRO_INFO).flatMap((m) => [m.label, m.does]),
    ...PACKS.flatMap((p) => [p.name, p.note]),
    ...ERROR_TABLE.flatMap((e) => [e.meaning, e.fix]),
  ];
  assert.deepEqual(keys.filter((k) => !DICT[k]), []);
});

test('translations keep the same placeholders', () => {
  const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const [key, [de, fr]] of Object.entries(DICT)) {
    assert.equal(holes(de), holes(key), key);
    assert.equal(holes(fr), holes(key), key);
  }
  assert.equal(translator('de')('{left} left.', { left: 3 }), 'Noch 3 übrig.');
});
