import type { BoardThemeId, SpriteSetId } from './themes.ts';

export interface AppSettings {
  spriteSetId: SpriteSetId;
  boardThemeId: BoardThemeId;
  soundEnabled: boolean;
  reducedMotion: boolean;
  devTwoPlayerEnabled: boolean;
}

const STORAGE_KEY = 'tiqichess.settings.v1';

export const DEFAULT_SETTINGS: AppSettings = {
  spriteSetId: 'chess',
  boardThemeId: 'WOOD',
  soundEnabled: true,
  reducedMotion: false,
  devTwoPlayerEnabled: false,
};

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      spriteSetId:
        parsed.spriteSetId === 'chess_green' || parsed.spriteSetId === 'chess_pink'
          ? parsed.spriteSetId
          : 'chess',
      boardThemeId:
        parsed.boardThemeId === 'EMERALD' ||
        parsed.boardThemeId === 'SAKURA' ||
        parsed.boardThemeId === 'SLATE'
          ? parsed.boardThemeId
          : 'WOOD',
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      reducedMotion: typeof parsed.reducedMotion === 'boolean' ? parsed.reducedMotion : false,
      devTwoPlayerEnabled:
        typeof parsed.devTwoPlayerEnabled === 'boolean' ? parsed.devTwoPlayerEnabled : false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(next: AppSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors on Safari private mode
  }
}
