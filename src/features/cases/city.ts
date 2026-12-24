// Exclude wildcard characters so a search always matches a literal city fragment.
export function parseCity(input?: string) {
  const city = input?.trim();
  return city && city.length <= 64 && /^[\p{L}\p{M} .'-]+$/u.test(city) ? city : undefined;
}
