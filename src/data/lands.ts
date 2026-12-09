import type { Ramp } from '../art/palette';

export interface Land {
  id: string;
  name: string;
  epithet: string;
  crystal: string;
  line: string;
  guardian: string | null;
  /** Position of the land's heart on the planet, in degrees. */
  lon: number;
  lat: number;
  /** Larger weight = smaller land. The Last Green is small and shrinking. */
  weight: number;
  ramp: Ramp;
}

export const LANDS: Land[] = [
  {
    id: 'verdant', name: 'Verdant Hollow', epithet: 'The Last Green', crystal: 'No crystal',
    line: 'The only land the blast spared. Forests, rivers and the last farms on Titan. It shrinks a little every night.',
    guardian: null, lon: 0, lat: 8, weight: 1.45,
    ramp: ['#8fae68', '#6f9150', '#557540', '#3e5833'],
  },
  {
    id: 'dustreach', name: 'Dustreach', epithet: 'The Land of Drought', crystal: 'Earth crystal',
    line: 'Endless sand over buried towns. Caravans live on hidden wells, and the dunes are always moving closer.',
    guardian: 'The Buried Maw', lon: 48, lat: -14, weight: 1,
    ramp: ['#d9bf8c', '#c2a26b', '#a08250', '#7c643e'],
  },
  {
    id: 'cinderdeep', name: 'Cinderdeep', epithet: 'The Land of Fire', crystal: 'Fire crystal',
    line: 'Rivers of slow lava and black-rock forges. Its smiths make the best steel on Titan, and they need the crystal’s heat to live.',
    guardian: 'The Furnace Walker', lon: 95, lat: 22, weight: 1,
    ramp: ['#b8673e', '#954a30', '#6e3428', '#4a2722'],
  },
  {
    id: 'ashen', name: 'Ashen Veil', epithet: 'The Land of Poison', crystal: 'Blight crystal',
    line: 'Ash storms and dead factories. Its people live behind sealed doors and breathe through filters.',
    guardian: 'The Hollow Chemist', lon: 140, lat: -20, weight: 1,
    ramp: ['#9a9a78', '#7d7f62', '#62654f', '#4a4d3e'],
  },
  {
    id: 'stormreach', name: 'Stormreach', epithet: 'The Land of Lightning', crystal: 'Storm crystal',
    line: 'Endless thunder, magnetic rock and broken towers that float above the ground.',
    guardian: 'The Tempest Warden', lon: -175, lat: 14, weight: 1,
    ramp: ['#8a93a6', '#6d7689', '#545c6e', '#3e4454'],
  },
  {
    id: 'frostglass', name: 'Frostglass', epithet: 'The Frozen Land', crystal: 'Frost crystal',
    line: 'Frozen lakes and buried research stations. Villages survive deep underground around old heat vents.',
    guardian: 'The Hollow Stag', lon: -130, lat: 48, weight: 1,
    ramp: ['#e3e6e2', '#c4ccce', '#9fadb3', '#7b8b93'],
  },
  {
    id: 'thornwild', name: 'Thornwild', epithet: 'The Land of Overgrowth', crystal: 'Growth crystal',
    line: 'Trees as tall as towers and roots that move at night. Some of its giant creatures are gentle. Most are not.',
    guardian: 'The Thorn Matriarch', lon: -85, lat: -26, weight: 1,
    ramp: ['#6f8a4e', '#4f6b3e', '#3a5233', '#2a3c28'],
  },
  {
    id: 'redwake', name: 'Redwake', epithet: 'The Land of the Blood Sun', crystal: 'Solar crystal',
    line: 'A red haze makes the daylight burn. Its people sleep by day and live by night.',
    guardian: 'The Sun-Eater', lon: -40, lat: 30, weight: 1,
    ramp: ['#b87a6c', '#9a5550', '#773d3d', '#552c30'],
  },
];
