import type { Country, Location } from '../types';

export interface AdministrativeLocationRef {
  countryId: string;
  cityId: string;
}

export interface NpcScheduleLocationResolution {
  /** Location allowed to remain authoritative on Character.location. */
  effectiveLocation?: Location;
  /** Exact stable administrative identity for the effective location. */
  administrativeRef: AdministrativeLocationRef | null;
  /** True only when a valid, uniquely-resolved scheduled destination differs. */
  shouldUpdateLocation: boolean;
  /** Invalid/ambiguous schedule destination is a projection only, never a location write. */
  rejectedScheduledLocation: boolean;
}

/**
 * Resolve a schedule's optional location against the authoritative world graph
 * before it is copied into Character.location. Schedule text is not itself a
 * location identity: unknown or ambiguous country/city names must not create
 * phantom canonical places. This does not calculate a route or claim travel.
 */
export function resolveNpcScheduleLocation(input: {
  currentLocation: Location | undefined;
  scheduledLocation: Location | undefined;
  countries: readonly Country[];
}): NpcScheduleLocationResolution {
  const currentRef = resolveAdministrativeLocationRef(input.currentLocation, input.countries);
  if (!input.scheduledLocation) {
    return { effectiveLocation: input.currentLocation, administrativeRef: currentRef,
      shouldUpdateLocation: false, rejectedScheduledLocation: false };
  }
  const scheduledRef = resolveAdministrativeLocationRef(input.scheduledLocation, input.countries);
  if (!scheduledRef) {
    return { effectiveLocation: input.currentLocation, administrativeRef: currentRef,
      shouldUpdateLocation: false, rejectedScheduledLocation: true };
  }
  const same = !!currentRef && currentRef.countryId === scheduledRef.countryId
    && currentRef.cityId === scheduledRef.cityId;
  return { effectiveLocation: same ? input.currentLocation : { ...input.scheduledLocation },
    administrativeRef: scheduledRef, shouldUpdateLocation: !same, rejectedScheduledLocation: false };
}

/** Resolve only exact, unique existing administrative identities; names are never promoted when ambiguous. */
export function resolveAdministrativeLocationRef(location: Location | undefined, countries: readonly Country[]): AdministrativeLocationRef | null {
  if (!location || !location.countryName?.trim() || !location.cityName?.trim()) return null;
  const matchingCountries = countries.filter(country => country.name.trim() === location.countryName.trim());
  if (matchingCountries.length !== 1) return null;
  const country = matchingCountries[0];
  const matchingCities = (country.cities || []).filter(city => city.name.trim() === location.cityName.trim());
  if (matchingCities.length !== 1) return null;
  const city = matchingCities[0];
  if (typeof country.id !== 'string' || !country.id.trim() || typeof city.id !== 'string' || !city.id.trim()) return null;
  return { countryId: country.id, cityId: city.id };
}

function isValidMovementIntent(value: any): boolean {
  if (!value || value.schemaVersion !== 1 || typeof value.movementId !== 'string' || !value.movementId.trim()
    || typeof value.actorCharacterId !== 'string' || !/^char_[A-Za-z0-9_-]{8,80}$/.test(value.actorCharacterId)
    || !['proposed', 'planned', 'in-transit', 'arrived', 'blocked', 'cancelled'].includes(value.status)
    || !Number.isFinite(value.requestedAtHours) || value.requestedAtHours < 0) return false;
  const validLocation = (row: any) => row && typeof row.countryId === 'string' && row.countryId.trim()
    && typeof row.cityId === 'string' && row.cityId.trim();
  if (!validLocation(value.fromLocation) || !validLocation(value.toLocation)) return false;
  if (value.estimatedArrivalAtHours !== undefined && (!Number.isFinite(value.estimatedArrivalAtHours) || value.estimatedArrivalAtHours < value.requestedAtHours)) return false;
  if (value.route !== undefined && (!value.route || typeof value.route.routeId !== 'string' || !value.route.routeId.trim()
    || typeof value.route.graphVersion !== 'string' || !value.route.graphVersion.trim()
    || typeof value.route.fromNodeId !== 'string' || !value.route.fromNodeId.trim()
    || typeof value.route.toNodeId !== 'string' || !value.route.toNodeId.trim()
    || (value.route.estimatedTravelHours !== undefined && (!Number.isFinite(value.route.estimatedTravelHours) || value.route.estimatedTravelHours < 0)))) return false;
  return true;
}

export function makeAdministrativeSpatialBinding(ref: AdministrativeLocationRef | null, previous?: {
  schemaVersion?: number; mapNodeId?: string; activeRouteId?: string; bindingStatus?: string;
  administrativeLocation?: { countryId: string; cityId: string };
  movementIntent?: import('./v216ModelExtensions').CharacterMovementIntentContract;
  mapNode?: import('./v216ModelExtensions').MapNodeReference;
  activeRoute?: import('./v216ModelExtensions').MapRouteReference;
}) {
  const sameAdministrativeLocation = !!ref && previous?.administrativeLocation?.countryId === ref.countryId
    && previous?.administrativeLocation?.cityId === ref.cityId;
  const keepNodeBinding = sameAdministrativeLocation && previous?.bindingStatus === 'node-bound' && (!!previous.mapNodeId || !!previous.mapNode);
  const keepTransit = sameAdministrativeLocation && previous?.bindingStatus === 'in-transit' && (!!previous.activeRouteId || !!previous.activeRoute || !!previous.movementIntent?.route);
  return {
    schemaVersion: 1 as const,
    bindingStatus: keepNodeBinding ? 'node-bound' as const : keepTransit ? 'in-transit' as const : 'administrative-only' as const,
    ...(ref ? { administrativeLocation: ref } : {}),
    ...(keepNodeBinding && previous?.mapNodeId ? { mapNodeId: previous.mapNodeId } : {}),
    ...(keepNodeBinding && previous?.mapNode ? { mapNode: previous.mapNode } : {}),
    ...(keepTransit && previous?.activeRouteId ? { activeRouteId: previous.activeRouteId } : {}),
    ...(keepTransit && previous?.activeRoute ? { activeRoute: previous.activeRoute } : {}),
    ...(sameAdministrativeLocation && isValidMovementIntent(previous?.movementIntent) ? { movementIntent: previous!.movementIntent } : {}),
  };
}
