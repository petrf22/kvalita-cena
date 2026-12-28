import { parseCoordinates } from './parse-coordinates';

describe('parseCoordinates', () => {
  // Stejné případy má mobilní ParseCoordinatesTest.kt.
  it.each([
    '48.7293, 20.7390',
    '48.7293,20.7390',
    '  48.7293 20.7390  ',
    '48,7293; 20,7390',
    '48,7293, 20,7390',
    '48.7293N, 20.7390E',
    '48.7293° N, 20.7390° E',
    'N 48.7293, E 20.7390',
    '20.7390E, 48.7293N',
    'N 48.7293 E 20.7390',
    'E 20.7390 N 48.7293',
    '48.7293N 20.7390E',
    'https://www.openstreetmap.org/#map=19/48.7293/20.7390&layers=N',
    'https://www.openstreetmap.org/#map=19/48.7293/20.7390',
    'https://www.openstreetmap.org/?mlat=48.7293&mlon=20.7390#map=12/50.1/14.4',
  ])('přečte „%s"', (input) => {
    expect(parseCoordinates(input)).toEqual({ lat: 48.7293, lon: 20.739 });
  });

  it('jih a západ jsou záporné', () => {
    expect(parseCoordinates('33.8500S, 70.6500W')).toEqual({ lat: -33.85, lon: -70.65 });
    expect(parseCoordinates('-33.8500, -70.6500')).toEqual({ lat: -33.85, lon: -70.65 });
  });

  it.each([
    '',
    'Smolník 210',
    '48.7293',
    '48,7293',
    '48,20',
    '98.7293, 20.7390',
    '48.7293, 200.7390',
    '48.7293N, 20.7390N',
    '-33.8500S, -70.6500W',
    '33.8500S, -70.6500W',
    '-33.8500N, 70.6500',
    'https://www.openstreetmap.org/?mlat=48,7293&mlon=20,7390',
    'https://www.openstreetmap.org/?mlat=48,7293&mlon=20,7390#map=12/50.1/14.4',
    'https://www.openstreetmap.org/?mlat=48.7293',
    'https://www.openstreetmap.org/#map=19/48,7293/20,7390',
    'https://www.openstreetmap.org/#map=19/48.7293/20.7390.5',
  ])('odmítne „%s"', (input) => {
    expect(parseCoordinates(input)).toBeNull();
  });
});
