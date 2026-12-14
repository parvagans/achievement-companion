import type { TrophyGrade as NativeTrophyGrade } from "@core/trophy";

export type { NativeTrophyGrade };

/** Values consumed by Steam's own app-details achievement components. */
export interface NativeSteamAchievement {
  readonly strID: string;
  readonly strName: string;
  readonly strDescription: string;
  readonly trophyGrade?: NativeTrophyGrade;
  readonly psnProgress?: number;
  readonly xeniaScore?: { readonly gamerscore: number; readonly description: string };
  readonly xboxNetworkScore?: { readonly gamerscore: number; readonly description: string };
  readonly strImage: string;
  readonly bAchieved: boolean;
  readonly bHidden: boolean;
  readonly rtUnlocked: number;
  readonly flMinProgress: number;
  readonly flCurrentProgress: number;
  readonly flMaxProgress: number;
  readonly flAchieved?: number;
}

export interface NativeSteamAchievements {
  readonly nAchieved: number;
  readonly nTotal: number;
  readonly vecHighlight: readonly NativeSteamAchievement[];
  readonly vecAchievedHidden: readonly NativeSteamAchievement[];
  readonly vecUnachieved: readonly NativeSteamAchievement[];
}
