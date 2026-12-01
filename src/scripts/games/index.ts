/**
 * アプリ館のミニゲーム集 — 館内オーバーレイパネルに mount する GameModule 群。
 * 各ゲームのロジックは同ディレクトリの各モジュールにあり、元の
 * src/pages/app/*.astro は変更していない。
 */

import type { GameModule } from "./kuma-sagashi";
import { kumaSagashi } from "./kuma-sagashi";
import { oekaki } from "./oekaki";
import { janken } from "./janken";
import { tapGame } from "./tap-game";

export type { GameModule } from "./kuma-sagashi";
export { kumaSagashi } from "./kuma-sagashi";
export { oekaki } from "./oekaki";
export { janken } from "./janken";
export { tapGame } from "./tap-game";

export const GAME_MODULES: Record<string, GameModule> = {
	"kuma-sagashi": kumaSagashi,
	oekaki: oekaki,
	janken: janken,
	"tap-game": tapGame,
};
