import type { RunLanguage } from './copy';
export const cities = [
  {id:'tokyo',en:'TOKYO',ja:'東京',landmark:'Tokyo Tower'},
  {id:'new-york',en:'NEW YORK',ja:'ニューヨーク',landmark:'Statue of Liberty'},
  {id:'bangkok',en:'BANGKOK',ja:'バンコク',landmark:'Temple of the Emerald Buddha'},
  {id:'paris',en:'PARIS',ja:'パリ',landmark:'Eiffel Tower'},
  {id:'cairo',en:'CAIRO',ja:'カイロ',landmark:'Pyramids of Giza'},
  {id:'london',en:'LONDON',ja:'ロンドン',landmark:'Elizabeth Tower / Big Ben'},
  {id:'rio',en:'RIO',ja:'リオ',landmark:'Christ the Redeemer'},
  {id:'sydney',en:'SYDNEY',ja:'シドニー',landmark:'Sydney Opera House'},
] as const;
export type CityId=typeof cities[number]['id'];
export const CITY_DELIVERIES=3;
export const HERO_CITY_MS=6000;
function offset(id:CityId) {return cities.findIndex(city=>city.id===id);}
export function cityForDeliveries(deliveries:number,start:CityId='tokyo') {return cities[(offset(start)+Math.floor(Math.max(0,deliveries)/CITY_DELIVERIES))%cities.length];}
export function cityForHero(elapsed:number,start:CityId='tokyo') {return cities[(offset(start)+Math.floor(Math.max(0,elapsed)/HERO_CITY_MS))%cities.length];}
export function cityName(id:CityId,language:RunLanguage) {return cities.find(city=>city.id===id)![language];}
const SCENERY_KEY='mempool-panic:scenery';
export function readSceneryCity():CityId {try {const saved=sessionStorage.getItem(SCENERY_KEY);return cities.find(city=>city.id===saved)?.id ?? 'tokyo';}catch{return 'tokyo';}}
export function rememberSceneryCity(city:CityId):void {try{sessionStorage.setItem(SCENERY_KEY,city);}catch{/* Decorative state is optional. */}}
