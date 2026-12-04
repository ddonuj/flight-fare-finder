import placesData from "@/data/places.json";

// Countries and cities users can pick for a custom route. Codes are IATA *city* codes
// (TYO = all Tokyo airports), which is what the fare search uses. The same JSON is copied
// next to the subscription Lambdas so the backend validates against the identical list.
export type City = { code: string; name: string; english: string };
export type Country = { code: string; name: string; english: string; cities: City[] };

export const COUNTRIES: Country[] = placesData;
export const DEFAULT_ORIGIN = "TPE";
export const MAX_ROUTES = 5;

const CITY_BY_CODE = new Map<string, City & { country: string }>(
  COUNTRIES.flatMap((country) =>
    country.cities.map((city) => [city.code, { ...city, country: country.code }] as const),
  ),
);

export function findCity(code: string) {
  return CITY_BY_CODE.get(code);
}

export function countryOf(code: string) {
  return CITY_BY_CODE.get(code)?.country;
}

function routeParts(route: string) {
  return route.split("-").map((code) => ({ code, city: CITY_BY_CODE.get(code) }));
}

// Plain text form, e.g. "台北(TPE) ✈ 東京(TYO)".
export function routeLabel(route: string) {
  return routeParts(route)
    .map((p) => `${p.city?.name ?? p.code}(${p.code})`)
    .join(" ✈ ");
}

// e.g. "Taipei → Tokyo"
export function routeEnglish(route: string) {
  return routeParts(route)
    .map((p) => p.city?.english ?? p.code)
    .join(" → ");
}

export function routeNames(route: string) {
  return routeParts(route).map((p) => ({ code: p.code, name: p.city?.name ?? p.code }));
}
