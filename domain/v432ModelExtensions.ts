/** Durable unified A/B/C admission application records; absent on legacy Factions. */
import type { FactionAdmissionApplicationRecord } from './factionAdmissionRules';

declare module '../types' {
  interface Faction {
    factionAdmissionApplications?: FactionAdmissionApplicationRecord[];
  }
}
