/**
 * くまさん探し — 10ラウンド、動物カードからくまを探すミニゲーム。
 * 元: src/pages/app/kuma-sagashi.astro（同ファイルは変更しない）
 * 館内オーバーレイパネルに mount できる GameModule への切り出し。
 */

export interface GameModule {
	id: string;
	title: string;
	intro: string;
	mount(root: HTMLElement): () => void;
}

const ANIMALS: readonly string[] = [
	"🐶", "🐱", "🐰", "🦊", "🐼", "🐨", "🐸", "🐵",
	"🐷", "🐯", "🦁", "🐮", "🐔", "🐧", "🐢", "🐙",
];
const TOTAL_ROUNDS = 10;

const CSS = `
.pg-game--kuma .game-shell {
	max-width: 560px;
}
.pg-game--kuma .game-status {
	display: flex;
	justify-content: space-between;
	gap: var(--spacing-4);
	margin-bottom: var(--spacing-4);
	font-size: var(--font-size-lg);
}
.pg-game--kuma .game-message {
	margin-bottom: var(--spacing-5);
	font-size: var(--font-size-lg);
	font-weight: 600;
	text-align: center;
	min-height: 2rem;
}
.pg-game--kuma .kuma-grid {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: var(--spacing-3);
}
.pg-game--kuma .kuma-card {
	aspect-ratio: 1;
	border: 0;
	border-radius: var(--radius-lg);
	background: var(--color-surface);
	box-shadow:
		inset 0 0 0 1px var(--color-border),
		var(--shadow-card);
	font-size: 3rem;
	line-height: 1;
	cursor: pointer;
	transition:
		scale var(--transition-fast),
		box-shadow var(--transition-fast);
}
.pg-game--kuma .kuma-card:hover:not(:disabled) {
	scale: 1.04;
}
.pg-game--kuma .kuma-card:disabled {
	cursor: default;
	opacity: 0.85;
}
.pg-game--kuma .kuma-card--found {
	background: var(--color-fill);
	box-shadow:
		inset 0 0 0 2px var(--color-brand),
		var(--shadow-card);
}
.pg-game--kuma .game-result {
	margin-top: var(--spacing-6);
	text-align: center;
}
.pg-game--kuma .game-result__text {
	margin-bottom: var(--spacing-4);
	font-size: var(--font-size-xl);
	font-weight: 600;
}
`;

const MARKUP = `
<div class="pg-game--kuma">
	<div class="game-shell">
		<div class="game-status" aria-live="polite">
			<span>だい <strong id="round">1</strong> かい / 10かい</span>
			<span>みつけた：<strong id="score">0</strong></span>
		</div>
		<p id="message" class="game-message">カードをタップしてね！</p>
		<div id="grid" class="kuma-grid" role="group" aria-label="どうぶつカード"></div>
		<div id="result" class="game-result" hidden>
			<p id="result-text" class="game-result__text"></p>
			<button id="again" type="button" class="btn">もういちど あそぶ</button>
		</div>
	</div>
</div>
`;

function shuffle<T>(arr: readonly T[]): T[] {
	const a: T[] = [...arr];
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}

export const kumaSagashi: GameModule = {
	id: "kuma-sagashi",
	title: "くまさん探し",
	intro:
		"どうぶつさんの中に、くまさんが1ぴきかくれているよ。カードをタップして、くまさんを見つけよう。10かいちょうせんだよ。",
	mount(root: HTMLElement): () => void {
		root.innerHTML = MARKUP;
		const style = document.createElement("style");
		style.textContent = CSS;
		root.appendChild(style);

		const grid = root.querySelector<HTMLDivElement>("#grid");
		const roundEl = root.querySelector<HTMLElement>("#round");
		const scoreEl = root.querySelector<HTMLElement>("#score");
		const messageEl = root.querySelector<HTMLParagraphElement>("#message");
		const resultEl = root.querySelector<HTMLDivElement>("#result");
		const resultTextEl = root.querySelector<HTMLParagraphElement>("#result-text");
		const againBtn = root.querySelector<HTMLButtonElement>("#again");

		let destroyed = false;
		let nextTimeoutId: number | null = null;

		const destroy = (): void => {
			destroyed = true;
			if (nextTimeoutId !== null) {
				window.clearTimeout(nextTimeoutId);
				nextTimeoutId = null;
			}
			root.innerHTML = "";
		};

		// 必須要素が揃わない場合は描画だけ残さず空にして終わる。
		if (!grid || !roundEl || !scoreEl || !messageEl || !resultEl || !resultTextEl || !againBtn) {
			root.innerHTML = "";
			return destroy;
		}

		let round = 1;
		let score = 0;
		let bearIndex = -1;
		let lock = false;

		function startRound(): void {
			lock = false;
			roundEl!.textContent = String(round);
			scoreEl!.textContent = String(score);
			messageEl!.textContent = "カードをタップしてね！";
			const picked = shuffle(ANIMALS).slice(0, 8);
			const cells = shuffle([...picked, "🐻"]);
			bearIndex = cells.indexOf("🐻");
			grid!.innerHTML = "";
			cells.forEach((animal, i) => {
				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = "kuma-card";
				btn.textContent = "？";
				btn.setAttribute("aria-label", `カード ${i + 1}`);
				btn.addEventListener("click", () => onPick(btn, animal, i));
				grid!.appendChild(btn);
			});
		}

		function onPick(btn: HTMLButtonElement, animal: string, i: number): void {
			if (lock || btn.disabled) return;
			btn.textContent = animal;
			btn.disabled = true;
			if (i === bearIndex) {
				lock = true;
				score++;
				scoreEl!.textContent = String(score);
				btn.classList.add("kuma-card--found");
				messageEl!.textContent = "みつけた！すごいね🎉";
				nextTimeoutId = window.setTimeout(next, 1000);
			} else {
				messageEl!.textContent = "ちがうどうぶつさんだったね。もういちど！";
			}
		}

		function next(): void {
			nextTimeoutId = null;
			if (destroyed) return;
			if (round >= TOTAL_ROUNDS) {
				showResult();
				return;
			}
			round++;
			startRound();
		}

		function showResult(): void {
			resultTextEl!.textContent = `10かいのうち、${score}かい見つけたよ！${score >= 8 ? "くまさんマスターだね🏆" : score >= 5 ? "よくがんばったね😊" : "つぎはもっと見つけられるよ！"}`;
			resultEl!.hidden = false;
			messageEl!.textContent = "おつかれさま！";
		}

		againBtn.addEventListener("click", () => {
			round = 1;
			score = 0;
			resultEl.hidden = true;
			startRound();
		});

		startRound();
		return destroy;
	},
};
