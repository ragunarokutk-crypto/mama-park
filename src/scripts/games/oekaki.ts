/**
 * おえかきパッド — キャンバス、8色、2種の太さ、消す、PNG保存。
 * 元: src/pages/app/oekaki.astro（同ファイルは変更しない）
 * 館内オーバーレイパネルに mount できる GameModule への切り出し。
 */

import type { GameModule } from "./kuma-sagashi";

const CSS = `
.pg-game--oekaki .game-shell {
	max-width: 760px;
}
.pg-game--oekaki .oekaki-tools {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: var(--spacing-3);
	margin-bottom: var(--spacing-4);
}
.pg-game--oekaki .oekaki-colors {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-2);
}
.pg-game--oekaki .color-btn {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	padding: 6px 12px 6px 8px;
	border: 0;
	border-radius: var(--radius-full);
	background: var(--color-surface);
	box-shadow: inset 0 0 0 1px var(--color-border);
	font: inherit;
	font-size: var(--font-size-sm);
	cursor: pointer;
}
.pg-game--oekaki .color-btn::before {
	content: "";
	width: 16px;
	height: 16px;
	border-radius: 50%;
	background: var(--swatch);
	box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.15);
}
.pg-game--oekaki .color-btn--active {
	box-shadow:
		inset 0 0 0 2px var(--color-brand),
		var(--shadow-sm);
}
.pg-game--oekaki .oekaki-sizes {
	display: flex;
	gap: var(--spacing-2);
}
.pg-game--oekaki .size-btn--active {
	box-shadow:
		inset 0 0 0 2px var(--color-brand),
		var(--shadow-sm);
}
.pg-game--oekaki .oekaki-canvas {
	display: block;
	width: 100%;
	height: auto;
	border-radius: var(--radius-lg);
	background: #fffdf8;
	box-shadow:
		inset 0 0 0 1px var(--color-border),
		var(--shadow-card);
	touch-action: none;
	cursor: crosshair;
}
.pg-game--oekaki .oekaki-actions {
	display: flex;
	flex-wrap: wrap;
	gap: var(--spacing-3);
	margin-top: var(--spacing-4);
}
.pg-game--oekaki .oekaki-note {
	margin-top: var(--spacing-3);
	min-height: 1.5rem;
	color: var(--color-text-secondary);
}
`;

const MARKUP = `
<div class="pg-game--oekaki">
	<div class="game-shell">
		<div class="oekaki-tools" role="group" aria-label="色と太さ">
			<div class="oekaki-colors" id="palette" role="group" aria-label="色">
				<button type="button" class="color-btn color-btn--active" data-color="#d96a7e" style="--swatch: #d96a7e" aria-label="ピンク">ピンク</button>
				<button type="button" class="color-btn" data-color="#e8a13c" style="--swatch: #e8a13c" aria-label="オレンジ">オレンジ</button>
				<button type="button" class="color-btn" data-color="#f2c94c" style="--swatch: #f2c94c" aria-label="きいろ">きいろ</button>
				<button type="button" class="color-btn" data-color="#7fb069" style="--swatch: #7fb069" aria-label="みどり">みどり</button>
				<button type="button" class="color-btn" data-color="#6a9fd8" style="--swatch: #6a9fd8" aria-label="あお">あお</button>
				<button type="button" class="color-btn" data-color="#9b7ede" style="--swatch: #9b7ede" aria-label="むらさき">むらさき</button>
				<button type="button" class="color-btn" data-color="#5b4a3f" style="--swatch: #5b4a3f" aria-label="ちゃいろ">ちゃいろ</button>
				<button type="button" class="color-btn" data-color="#fffdf8" style="--swatch: #fffdf8" aria-label="消しゴム">けしゴム</button>
			</div>
			<div class="oekaki-sizes" role="group" aria-label="太さ">
				<button type="button" class="btn btn--ghost btn--sm size-btn size-btn--active" data-size="6">ふつう</button>
				<button type="button" class="btn btn--ghost btn--sm size-btn" data-size="16">ふとい</button>
			</div>
		</div>
		<canvas id="canvas" width="900" height="520" class="oekaki-canvas" aria-label="おえかきキャンバス">
			おえかきキャンバスです。このブラウザでは表示できません。
		</canvas>
		<div class="oekaki-actions">
			<button id="clear" type="button" class="btn btn--ghost">ぜんぶけす</button>
			<button id="save" type="button" class="btn">絵をほぞんする</button>
		</div>
		<p id="saved-note" class="oekaki-note" aria-live="polite"></p>
	</div>
</div>
`;

interface Point {
	x: number;
	y: number;
}

export const oekaki: GameModule = {
	id: "oekaki",
	title: "おえかきパッド",
	intro:
		"すきな色を選んで、キャンバスにじゆうにおえかきしよう。かいた絵は、ほぞんボタンでダウンロードできるよ。",
	mount(root: HTMLElement): () => void {
		root.innerHTML = MARKUP;
		const style = document.createElement("style");
		style.textContent = CSS;
		root.appendChild(style);

		const destroy = (): void => {
			root.innerHTML = "";
		};

		const canvas = root.querySelector<HTMLCanvasElement>("#canvas");
		const palette = root.querySelector<HTMLDivElement>("#palette");
		const clearBtn = root.querySelector<HTMLButtonElement>("#clear");
		const saveBtn = root.querySelector<HTMLButtonElement>("#save");
		const savedNote = root.querySelector<HTMLParagraphElement>("#saved-note");

		// 必須要素または 2D コンテキストが取れない場合は描画を空にして終わる。
		if (!canvas || !palette || !clearBtn || !saveBtn || !savedNote) {
			root.innerHTML = "";
			return destroy;
		}
		const ctx = canvas.getContext("2d");
		if (!ctx) {
			root.innerHTML = "";
			return destroy;
		}

		let color = "#d96a7e";
		let size = 6;
		let drawing = false;
		let last: Point | null = null;

		ctx.lineCap = "round";
		ctx.lineJoin = "round";
		ctx.fillStyle = "#fffdf8";
		ctx.fillRect(0, 0, canvas.width, canvas.height);

		function pos(e: PointerEvent): Point {
			const rect = canvas!.getBoundingClientRect();
			return {
				x: ((e.clientX - rect.left) / rect.width) * canvas!.width,
				y: ((e.clientY - rect.top) / rect.height) * canvas!.height,
			};
		}

		function start(e: PointerEvent): void {
			drawing = true;
			last = pos(e);
			canvas!.setPointerCapture(e.pointerId);
		}

		function draw(e: PointerEvent): void {
			if (!drawing || !last) return;
			const p = pos(e);
			ctx!.strokeStyle = color;
			ctx!.lineWidth = size;
			ctx!.beginPath();
			ctx!.moveTo(last.x, last.y);
			ctx!.lineTo(p.x, p.y);
			ctx!.stroke();
			last = p;
		}

		function stop(): void {
			drawing = false;
			last = null;
		}

		canvas.addEventListener("pointerdown", start);
		canvas.addEventListener("pointermove", draw);
		canvas.addEventListener("pointerup", stop);
		canvas.addEventListener("pointercancel", stop);

		palette.addEventListener("click", (e: MouseEvent) => {
			const target = e.target as HTMLElement | null;
			const btn = target?.closest<HTMLButtonElement>("[data-color]");
			if (!btn) return;
			color = btn.dataset.color ?? color;
			palette
				.querySelectorAll(".color-btn")
				.forEach((b) => b.classList.toggle("color-btn--active", b === btn));
		});

		root.querySelectorAll<HTMLButtonElement>(".size-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				size = Number(btn.dataset.size);
				root
					.querySelectorAll(".size-btn")
					.forEach((b) => b.classList.toggle("size-btn--active", b === btn));
			});
		});

		clearBtn.addEventListener("click", () => {
			ctx.fillStyle = "#fffdf8";
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			savedNote.textContent = "";
		});

		saveBtn.addEventListener("click", () => {
			const a = document.createElement("a");
			a.href = canvas.toDataURL("image/png");
			a.download = "oekaki.png";
			a.click();
			savedNote.textContent = "絵をほぞんしたよ！ダウンロードフォルダを見てね。";
		});

		return destroy;
	},
};
