/**
 * タップゲーム — 30秒タイマー、お星さまタップ、タイマーバー。
 * 元: src/pages/app/tap-game.astro（同ファイルは変更しない）
 * 館内オーバーレイパネルに mount できる GameModule への切り出し。
 */

import type { GameModule } from "./kuma-sagashi";

const GAME_SECONDS = 30;

const CSS = `
.pg-game--tap .game-shell {
	max-width: 640px;
}
.pg-game--tap .game-status {
	display: flex;
	justify-content: space-between;
	gap: var(--spacing-4);
	margin-bottom: var(--spacing-3);
	font-size: var(--font-size-lg);
}
.pg-game--tap .tap-timer {
	height: 10px;
	margin-bottom: var(--spacing-4);
	border-radius: var(--radius-full);
	background: var(--color-fill);
	overflow: hidden;
}
.pg-game--tap .tap-timer__bar {
	height: 100%;
	width: 100%;
	border-radius: var(--radius-full);
	background: var(--color-brand);
	transition: width 1s linear;
}
.pg-game--tap .tap-field {
	position: relative;
	height: 340px;
	border-radius: var(--radius-lg);
	background: var(--color-surface);
	box-shadow:
		inset 0 0 0 1px var(--color-border),
		var(--shadow-card);
	overflow: hidden;
}
.pg-game--tap .tap-star {
	position: absolute;
	border: 0;
	background: transparent;
	font-size: 2.5rem;
	line-height: 1;
	cursor: pointer;
	padding: 4px;
	animation: pop 0.25s ease-out;
}
@keyframes pop {
	from {
		scale: 0.4;
		opacity: 0;
	}
	to {
		scale: 1;
		opacity: 1;
	}
}
.pg-game--tap .game-message {
	margin-top: var(--spacing-4);
	margin-bottom: var(--spacing-5);
	font-size: var(--font-size-xl);
	font-weight: 600;
	text-align: center;
	min-height: 2rem;
}
.pg-game--tap .game-result {
	text-align: center;
}
`;

const MARKUP = `
<div class="pg-game--tap">
	<div class="game-shell">
		<div class="game-status" aria-live="polite">
			<span>のこり時間：<strong id="time">30</strong>びょう</span>
			<span>取ったお星さま：<strong id="score">0</strong></span>
		</div>
		<div class="tap-timer" aria-hidden="true">
			<div id="timer-bar" class="tap-timer__bar"></div>
		</div>
		<div id="field" class="tap-field" aria-label="お星さまが出る場所"></div>
		<p id="message" class="game-message" aria-live="polite">スタートを押してね！</p>
		<div class="game-result">
			<button id="start" type="button" class="btn">スタート！</button>
		</div>
	</div>
</div>
`;

export const tapGame: GameModule = {
	id: "tap-game",
	title: "タップゲーム",
	intro:
		"スタートを押したら、30びょうのあいだにお星さまをどんどんタップ！何こ取れるかな？",
	mount(root: HTMLElement): () => void {
		root.innerHTML = MARKUP;
		const style = document.createElement("style");
		style.textContent = CSS;
		root.appendChild(style);

		const field = root.querySelector<HTMLDivElement>("#field");
		const timeEl = root.querySelector<HTMLElement>("#time");
		const scoreEl = root.querySelector<HTMLElement>("#score");
		const timerBar = root.querySelector<HTMLDivElement>("#timer-bar");
		const messageEl = root.querySelector<HTMLParagraphElement>("#message");
		const startBtn = root.querySelector<HTMLButtonElement>("#start");

		let timerId: number | null = null;

		const destroy = (): void => {
			if (timerId !== null) {
				window.clearInterval(timerId);
				timerId = null;
			}
			root.innerHTML = "";
		};

		if (!field || !timeEl || !scoreEl || !timerBar || !messageEl || !startBtn) {
			root.innerHTML = "";
			return destroy;
		}

		let score = 0;
		let secondsLeft = GAME_SECONDS;
		let playing = false;

		function spawnStar(): void {
			field!.innerHTML = "";
			const star = document.createElement("button");
			star.type = "button";
			star.className = "tap-star";
			star.textContent = "⭐";
			star.setAttribute("aria-label", "お星さま");
			const maxX = Math.max(0, field!.clientWidth - 64);
			const maxY = Math.max(0, field!.clientHeight - 64);
			star.style.left = `${Math.floor(Math.random() * maxX)}px`;
			star.style.top = `${Math.floor(Math.random() * maxY)}px`;
			star.addEventListener("click", () => {
				if (!playing) return;
				score++;
				scoreEl!.textContent = String(score);
				spawnStar();
			});
			field!.appendChild(star);
		}

		function endGame(): void {
			playing = false;
			if (timerId !== null) {
				window.clearInterval(timerId);
				timerId = null;
			}
			field!.innerHTML = "";
			messageEl!.textContent = `おわり！${score}このお星さまを取ったよ！${score >= 20 ? "すごい！スター名人だね🏆" : score >= 10 ? "よくがんばったね😊" : "つぎはもっと取れるよ！"}`;
			startBtn!.textContent = "もういちど あそぶ";
			startBtn!.disabled = false;
		}

		function startGame(): void {
			score = 0;
			secondsLeft = GAME_SECONDS;
			playing = true;
			scoreEl!.textContent = "0";
			timeEl!.textContent = String(secondsLeft);
			timerBar!.style.width = "100%";
			messageEl!.textContent = "お星さまをタップ！";
			startBtn!.disabled = true;
			spawnStar();
			timerId = window.setInterval(() => {
				secondsLeft--;
				timeEl!.textContent = String(Math.max(0, secondsLeft));
				timerBar!.style.width = `${Math.max(0, (secondsLeft / GAME_SECONDS) * 100)}%`;
				if (secondsLeft <= 0) endGame();
			}, 1000);
		}

		startBtn.addEventListener("click", startGame);

		return destroy;
	},
};
