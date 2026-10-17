// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { cities, cityForDeliveries, cityForHero, cityName, readSceneryCity, rememberSceneryCity } from '../src/flow/cities';
beforeEach(()=>sessionStorage.clear());
describe('decorative world journey',()=>{
  it('alternates regions and cycles through eight cities without affecting the score rules',()=>{
    expect(cities.map(c=>c.id)).toEqual(['tokyo','new-york','bangkok','paris','cairo','london','rio','sydney']);
    expect(cityForDeliveries(0).id).toBe('tokyo');expect(cityForDeliveries(2).id).toBe('tokyo');
    expect(cityForDeliveries(3).id).toBe('new-york');expect(cityForDeliveries(6).id).toBe('bangkok');
    expect(cityForDeliveries(24).id).toBe('tokyo');expect(cityForDeliveries(3,'rio').id).toBe('sydney');
  });
  it('changes title scenery every six seconds and preserves the city through navigation and reload',()=>{
    expect(cityForHero(5999).id).toBe('tokyo');expect(cityForHero(6000).id).toBe('new-york');
    rememberSceneryCity('cairo');expect(readSceneryCity()).toBe('cairo');
    expect(cityForHero(0,readSceneryCity()).id).toBe('cairo');expect(cityForDeliveries(0,readSceneryCity()).id).toBe('cairo');
    expect(cityName('bangkok','ja')).toBe('バンコク');
    sessionStorage.setItem('mempool-panic:scenery','invalid');expect(readSceneryCity()).toBe('tokyo');
  });
});
