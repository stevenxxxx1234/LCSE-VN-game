export type PortraitAssetGender = 'male' | 'female';

/** A reusable half-body + full-body portrait pair, independent from character lifecycle. */
export interface PortraitAsset {
    id: number;
    gender: PortraitAssetGender;
    name: string;
    portraitFile: File;
    fullBodyFile: File;
    createdAt: number;
    updatedAt: number;
}
