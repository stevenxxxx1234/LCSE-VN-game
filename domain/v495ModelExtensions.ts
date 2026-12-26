import '../types';

declare module '../types' {
  interface Profession {
    professionJobProfileId?: string;
    professionJobProfileVersion?: number;
    professionDefinitionId?: string;
    professionDefinitionVersion?: number;
    privateServiceTargetCharacterId?: string;
  }
}
