import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveNpcScheduleLocation } from '../.test-build/domain/spatialBindingRules.js';

const countries = [
  { id: 'country-east', name: '东洲', cities: [
    { id: 'city-river', name: '临江城', factions: [] },
    { id: 'city-capital', name: '京城', factions: [] },
  ] },
  { id: 'country-west', name: '西洲', cities: [
    { id: 'city-river-west', name: '临江城', factions: [] },
  ] },
];
const current = { countryName: '东洲', cityName: '京城' };
const validDestination = { countryName: '东洲', cityName: '临江城' };

const valid = resolveNpcScheduleLocation({ currentLocation: current, scheduledLocation: validDestination, countries });
assert.equal(valid.shouldUpdateLocation, true);
assert.deepEqual(valid.effectiveLocation, validDestination);
assert.deepEqual(valid.administrativeRef, { countryId: 'country-east', cityId: 'city-river' });
assert.equal(valid.rejectedScheduledLocation, false);

const unknown = resolveNpcScheduleLocation({ currentLocation: current,
  scheduledLocation: { countryName: '东洲', cityName: '不存在的城' }, countries });
assert.equal(unknown.shouldUpdateLocation, false, 'unknown scheduled city cannot overwrite canonical Character.location');
assert.deepEqual(unknown.effectiveLocation, current);
assert.deepEqual(unknown.administrativeRef, { countryId: 'country-east', cityId: 'city-capital' });
assert.equal(unknown.rejectedScheduledLocation, true);

const ambiguousCountry = resolveNpcScheduleLocation({ currentLocation: current,
  scheduledLocation: { countryName: '东洲', cityName: '临江城' },
  countries: [...countries, { id: 'country-east-duplicate', name: '东洲', cities: [{ id: 'city-other', name: '临江城', factions: [] }] }] });
assert.equal(ambiguousCountry.shouldUpdateLocation, false, 'ambiguous country identity must fail closed');
assert.deepEqual(ambiguousCountry.effectiveLocation, current);

const ambiguousCity = resolveNpcScheduleLocation({ currentLocation: current,
  scheduledLocation: { countryName: '东洲', cityName: '临江城' },
  countries: [{ ...countries[0], cities: [...countries[0].cities, { id: 'city-river-duplicate', name: '临江城', factions: [] }] }] });
assert.equal(ambiguousCity.shouldUpdateLocation, false, 'ambiguous city identity must fail closed');

const same = resolveNpcScheduleLocation({ currentLocation: current,
  scheduledLocation: { ...current }, countries });
assert.equal(same.shouldUpdateLocation, false, 'same administrative identity is not rewritten');
assert.equal(same.rejectedScheduledLocation, false);

const source = fs.readFileSync(new URL('../services/actionHandler.ts', import.meta.url), 'utf8');
assert.match(source, /resolveNpcScheduleLocation\(\{[\s\S]*?currentLocation:\s*character\.location[\s\S]*?scheduledLocation:\s*update\.location/,
  'WorldTick schedule integration must resolve the destination against the authoritative graph');
assert.match(source, /if\s*\(locationResolution\.shouldUpdateLocation\s*&&\s*locationResolution\.effectiveLocation\)[\s\S]*?patch\.location\s*=\s*locationResolution\.effectiveLocation/);
assert.doesNotMatch(source, /patch\.location\s*=\s*update\.location/, 'raw schedule text must never be copied directly to canonical location');

console.log('V20.71.78 NPC schedule location authority: exact identity resolution, unknown/ambiguous destination fail-closed, existing valid location projection preserved — PASS');
