// What can be bought. Pure data: the server charges from this, the pages show it. Prices are euro cents.
export const PACKS = [
  { id: 'single', name: '1 studio master', cents: 499, masters: 1, minutes: 0, note: '€4.99 each' },
  { id: 'five', name: '5 studio masters', cents: 1900, masters: 5, minutes: 0, note: '€3.80 each' },
  { id: 'api-100', name: '100 API minutes', cents: 1500, masters: 0, minutes: 100, note: '€0.15 a minute' },
  { id: 'api-500', name: '500 API minutes', cents: 5900, masters: 0, minutes: 500, note: '€0.12 a minute' },
  { id: 'api-2000', name: '2000 API minutes', cents: 17900, masters: 0, minutes: 2000, note: '€0.09 a minute' },
] as const;

export type PackId = (typeof PACKS)[number]['id'];
export const price = (cents: number) => `€${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
