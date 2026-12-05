/** Default settings per building type (design assumptions, not law, except where noted). */
import type { BuildingType, Settings } from './engine';
import { DEFAULT_INTERPRETATIONS } from './rules';

export const TYPE_DEFAULTS: Record<BuildingType, Pick<Settings, 'groundFloorM' | 'upperFloorM' | 'minPlateWidthM' | 'efficiencyPct' | 'avgUnitM2'>> = {
  // 3.6 + 7 × 2.7 = 22.5 m < 23 m → 8 storeys low-rise; 2.7 ≥ 2.60 legal minimum (MR 55 ข้อ 22).
  condo: { groundFloorM: 3.6, upperFloorM: 2.7, minPlateWidthM: 12, efficiencyPct: 75, avgUnitM2: 35 },
  hotel: { groundFloorM: 4.5, upperFloorM: 3.0, minPlateWidthM: 12, efficiencyPct: 62, avgUnitM2: 32 },
  office: { groundFloorM: 4.5, upperFloorM: 3.6, minPlateWidthM: 15, efficiencyPct: 80, avgUnitM2: 150 },
  retail: { groundFloorM: 4.5, upperFloorM: 4.0, minPlateWidthM: 20, efficiencyPct: 70, avgUnitM2: 120 },
};

export const BUILDING_TYPE_LABEL: Record<BuildingType, string> = {
  condo: 'Condo',
  hotel: 'Hotel',
  office: 'Office',
  retail: 'Retail',
};

export function defaultSettings(t: BuildingType): Settings {
  return {
    ...TYPE_DEFAULTS[t],
    parkingFloorM: 3.0,
    rainBonusPct: 0,
    parkingM2PerCar: 30,
    areaUnit: 'm2',
    interpretations: { ...DEFAULT_INTERPRETATIONS },
    rulesOff: [],
  };
}
