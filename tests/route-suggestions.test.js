import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestStops } from '../src/lib/route-suggestions.js';
import { orderedStops } from '../src/lib/ride-segments.js';

test('long routes suggest spaced stops even without geocoding', () => {
  const route = {distance_m:570600, geometry:[[78,17],[78.01,17],[78.02,17],[83,17]],
    roadSections:[{distance:285300,name:'West Road'},{distance:285300,name:'East Road'}]};
  const points = suggestStops(route);
  assert.equal(points.length,8);
  assert.equal(points[0].distance,'63.4 km');
  assert.equal(points[0].name,'West Road');
  assert.equal(points.at(-1).name,'East Road');
  assert.equal(orderedStops(route,'Start','End',points).length,10);
});
test('route changes move suggestions and points remain valid on bends', () => {
  const a = {distance_m:6400,geometry:[[78,17],[78,17.03],[78.03,17.03]]};
  const b = {...a,geometry:[[78,17],[78.03,17],[78.03,17.03]]};
  assert.notDeepEqual(suggestStops(a),suggestStops(b));
  for (const route of [a,b]) {
    const points = suggestStops(route);
    assert.equal(orderedStops(route,'Start','End',points).length,points.length+2);
  }
  assert.deepEqual(suggestStops({geometry:[],distance_m:6400}),[]);
});
