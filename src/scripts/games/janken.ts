/**
 * じゃんけん — 勝ち・負け・あいこカウント、リセット。
 * 元: src/pages/app/janken.astro（同ファイルは変更しない）
 * 館内オーバーレイパネルに mount できる GameModule への切り出し。
 */

import type { GameModule } from "./kuma-sagashi";

type Hand = "rock" | "scissors" | "paper";

const HANDS: Record<Hand, { emoji: string; label: string; beats: Hand }> = {
	rock: { emoji: "✊", label: "グー", beats: "scissors" },
	scissors: { emoji: "✌️", label: "チョキ", beats: "paper" },
	paper: { emoji: "✋", label: "パー", beats: "rock" },
};
const HAND_KEYS: readonly Hand[] = ["rock", "scissors", "paper"];

const CSS = `
.pg-game--janken .game-shell {
	max-width: 560px;
}
.pg-game--janken .janken-arena {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: var(--spacing-6);
	margin-bottom: var(--spacing-4);
}
.pg-game--janken .janken-side {
	text-align: center;
}
.pg-game--janken .janken-label {
	margin-bottom: var(--spacing-2);
	font-size: var(--font-size-sm);
	color: var(--color-text-secondary);
}
.pg-game--janken .janken-hand {
	font-size: 4rem;
	line-height: 1;
	min-height: 4rem;
}
.pg-game--janken .janken-vs {
	font-family: var(--font-mono);
	font-size: var(--font-size-lg);
	font-weight: 700;
	color: var(--color-muted);
}
.pg-game--janken .game-message {
	margin-bottom: var(--spacing-5);
	font-size: var(--font-size-xl);
	font-weight: 600;
	text-align: center;
	min-height: 2rem;
}
.pg-game--janken .janken-buttons {
	display: flex;
	justify-content: center;
	gap: var(--spacing-4);
	margin-bottom: var(--spacing-6);
}
.pg-game--janken .janken-btn {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: var(--spacing-1);
	width: 96px;
	padding: var(--spacing-4) var(--spacing-2);
	border: 0;
	border-radius: var(--radius-lg);
	background: var(--color-surface);
	box-shadow:
		inset 0 0 0 1px var(--color-border),
		var(--shadow-card);
	font-size: 2.5rem;
	line-height: 1;
	cursor: pointer;
	transition:
		scale var(--transition-fast),
		box-shadow var(--transition-fast);
}
.pg-game--janken .janken-btn:hover {
	scale: 1.05;
}
.pg-game--janken .janken-btn span {
	font-size: var(--font-size-sm);
	font-weight: 600;
	color: var(--color-text);
}
.pg-game--janken .game-status {
	display: flex;
	justify-content: center;
	gap: var(--spacing-6);
	margin-bottom: var(--spacing-4);
	font-size: var(--font-size-lg);
}
.pg-game--janken .game-result {
	text-align: center;
}
`;

const MARKUP = `
<div class="pg-game--janken">
	<div class="game-shell">
		<div class="janken-arena">
			<div class="janken-side">
				<p class="janken-label">あなた</p>
				<p id="you-hand" class="janken-hand" aria-live="polite">？</p>
			</div>
			<p class="janken-vs" aria-hidden="true">VS</p>
			<div class="janken-side">
				<p class="janken-label">コンピューター</p>
				<p id="cpu-hand" class="janken-hand" aria-live="polite">？</p>
			</div>
		</div>
		<p id="result" class="game-message" aria-live="polite">手をえらんでね！</p>
		<div class="janken-buttons" role="group" aria-label="あなたの手">
			<button type="button" class="janken-btn" data-hand="rock">✊<span>グー</span></button>
			<button type="button" class="janken-btn" data-hand="scissors">✌️<span>チョキ</span></button>
			<button type="button" class="janken-btn" data-hand="paper">✋<span>パー</span></button>
		</div>
		<div class="game-status">
			<span>勝ち：<strong id="wins">0</strong></span>
			<span>負け：<strong id="losses">0</strong></span>
			<span>あいこ：<strong id="draws">0</strong></span>
		</div>
		<div class="game-result">
			<button id="reset" type="button" class="btn btn--ghost">きろくをリセット</button>
		</div>
	</div>
</div>
`;

function isHand(value: string | undefined): value is Hand {
	return value === "rock" || value === "scissors" || value === "paper";
}

export const janken: GameModule = {
	id: "janken",
	title: "じゃんけん",
	intro:
		"グー・チョキ・パーのどれかをタップして、コンピューターとじゃんけんしよう。何回勝てるかな？",
	mount(root: HTMLElement): () => void {
		root.innerHTML = MARKUP;
		const style = document.createElement("style");
		style.textContent = CSS;
		root.appendChild(style);

		const destroy = (): void => {
			root.innerHTML = "";
		};

		const youHandEl = root.querySelector<HTMLParagraphElement>("#you-hand");
		const cpuHandEl = root.querySelector<HTMLParagraphElement>("#cpu-hand");
		const resultEl = root.querySelector<HTMLParagraphElement>("#result");
		const winsEl = root.querySelector<HTMLElement>("#wins");
		const lossesEl = root.querySelector<HTMLElement>("#losses");
		const drawsEl = root.querySelector<HTMLElement>("#draws");
		const resetBtn = root.querySelector<HTMLButtonElement>("#reset");

		if (!youHandEl || !cpuHandEl || !resultEl || !winsEl || !lossesEl || !drawsEl || !resetBtn) {
			root.innerHTML = "";
			return destroy;
		}

		let wins = 0;
		let losses = 0;
		let draws = 0;

		root.querySelectorAll<HTMLButtonElement>(".janken-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				const you = btn.dataset.hand;
				if (!isHand(you)) return;
				const cpu = HAND_KEYS[Math.floor(Math.random() * HAND_KEYS.length)];
				youHandEl.textContent = HANDS[you].emoji;
				cpuHandEl.textContent = HANDS[cpu].emoji;
				if (you === cpu) {
					draws++;
					drawsEl.textContent = String(draws);
					resultEl.textContent = "あいこ！もういっかい！";
				} else if (HANDS[you].beats === cpu) {
					wins++;
					winsEl.textContent = String(wins);
					resultEl.textContent = "勝ち！すごいね🎉";
				} else {
					losses++;
					lossesEl.textContent = String(losses);
					resultEl.textContent = "負けちゃった…つぎは勝てるよ！";
				}
			});
		});

		resetBtn.addEventListener("click", () => {
			wins = 0;
			losses = 0;
			draws = 0;
			winsEl.textContent = "0";
			lossesEl.textContent = "0";
			drawsEl.textContent = "0";
			youHandEl.textContent = "？";
			cpuHandEl.textContent = "？";
			resultEl.textContent = "手をえらんでね！";
		});

		return destroy;
	},
};
