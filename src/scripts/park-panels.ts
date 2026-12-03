// 館内パネル：3Dの部屋の中でゲーム・記事・連絡先を開くためのHTMLオーバーレイ。
// 3Dの部屋は背後に残り、パネルを閉じると部屋に戻る。別ページへは遷移しない。
// park3d.ts からは CustomEvent（park:open-game / park:open-article / park:open-contact）
// で呼ばれ、開閉は park:panel-opened / park:panel-closed で park3d.ts へ知らせる。
import { GAME_MODULES, type GameModule } from "./games/index.js";
import { mountDiet } from "./diet.js";

export interface ParkArticle {
	slug: string;
	title: string;
	url: string;
	category: string;
	description: string;
	badge: string;
	paid: boolean;
	linkOnly: boolean;
	body: string[];
}

export interface ParkContact {
	id: string;
	title: string;
	url: string;
	badge: string;
}

export interface ParkProduct {
	id: string;
	title: string;
	short: string;
	url: string;
	badge: string;
	description: string;
	image: string;
}

interface ParkData {
	games: Array<{ id: string; title: string; url: string; badge: string }>;
	articles: ParkArticle[];
	contacts: ParkContact[];
	products: ParkProduct[];
}

const HALL_META = {
	app: { name: "遊び館", accent: "#c7526a" },
	notes: { name: "読み物館", accent: "#b97f2a" },
	contact: { name: "奥の院", accent: "#6f5bb5" },
	shop: { name: "おみせ", accent: "#b6542f" },
} as const;

type HallKey = keyof typeof HALL_META;

let styleInjected = false;

function injectStyles(): void {
	if (styleInjected) return;
	styleInjected = true;
	const style = document.createElement("style");
	style.textContent = `
.park-panel { position: fixed; inset: 0; z-index: 80; display: flex; align-items: center; justify-content: center; padding: 16px; }
.park-panel__backdrop { position: absolute; inset: 0; background: rgba(74, 50, 48, 0.45); }
.park-panel__sheet { position: relative; width: min(680px, 100%); max-height: 88vh; display: flex; flex-direction: column; background: #fffdf6; border: 3px solid #8a6a4f; border-radius: 18px; box-shadow: 0 24px 64px rgba(74, 50, 48, 0.35); overflow: hidden; }
.park-panel__head { display: flex; align-items: flex-start; gap: 12px; padding: 16px 20px; background: var(--park-accent, #c7526a); color: #fffdf6; }
.park-panel__head-text { flex: 1; min-width: 0; }
.park-panel__eyebrow { font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.85; }
.park-panel__title { font-size: 1.25rem; line-height: 1.3; font-weight: 700; margin-top: 2px; overflow-wrap: break-word; }
.park-panel__close { flex-shrink: 0; width: 36px; height: 36px; border: 0; border-radius: 50%; background: #fffdf6; color: #4a3230; font-size: 1.1rem; font-weight: 700; line-height: 1; cursor: pointer; }
.park-panel__body { overflow-y: auto; padding: 20px 22px; line-height: 1.9; color: var(--color-text); }
.park-panel__body h3 { margin: 20px 0 8px; font-size: 1.1rem; }
.park-panel__body h3:first-child { margin-top: 0; }
.park-panel__body p { margin: 0 0 12px; }
.park-panel__body ul { margin: 0 0 12px; padding-left: 1.4em; }
.park-panel__body li { margin-bottom: 4px; }
.park-panel__intro { margin-bottom: 16px; color: var(--color-text-secondary); }
.park-panel__paid { margin: 20px 0 4px; padding: 14px 16px; border: 2px dashed #e8a94e; border-radius: 12px; background: #fff3e6; }
.park-panel__paid p { margin: 0 0 10px; font-weight: 600; }
.park-panel__foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 20px; border-top: 1px solid var(--color-border); background: var(--color-surface); }
.park-panel__note-link { font-size: 0.875rem; }
.park-panel__contact-desc { margin-bottom: 16px; }
.park-panel__contact-actions { display: flex; flex-direction: column; gap: 10px; }
.park-panel__contact-actions .btn { justify-content: center; }
.park-panel__contact-note { margin-top: 16px; font-size: 0.875rem; color: var(--color-text-secondary); }
.park-panel__product-img { display: block; width: 100%; height: auto; border-radius: 12px; border: 1px solid var(--color-border); margin-bottom: 14px; }
.park-panel__product-price { font-size: 1.25rem; font-weight: 700; margin: 0 0 12px; }
.park-panel__product-actions { display: flex; flex-direction: column; gap: 10px; }
.park-panel__game { min-height: 200px; }
@media (max-width: 640px) {
  .park-panel { padding: 8px; }
  .park-panel__sheet { max-height: 92vh; }
  .park-panel__body { padding: 16px; }
}
`;
	document.head.appendChild(style);
}

function escapeHtml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

function readParkData(): ParkData {
	const fallback: ParkData = { games: [], articles: [], contacts: [], products: [] };
	const el = document.getElementById("park-data");
	if (!el || !el.textContent) return fallback;
	try {
		const parsed = JSON.parse(el.textContent) as ParkData;
		return {
			games: Array.isArray(parsed.games) ? parsed.games : [],
			articles: Array.isArray(parsed.articles) ? parsed.articles : [],
			contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
			products: Array.isArray(parsed.products) ? parsed.products : [],
		};
	} catch {
		return fallback;
	}
}

/** 本文の行配列をHTMLに変える。"## "は見出し、"- "は箇条書き、それ以外は段落。 */
function renderArticleBody(body: string[]): string {
	let html = "";
	let inList = false;
	const closeList = () => {
		if (inList) {
			html += "</ul>";
			inList = false;
		}
	};
	for (const line of body) {
		if (line.startsWith("## ")) {
			closeList();
			html += `<h3>${escapeHtml(line.slice(3).trim())}</h3>`;
		} else if (line.startsWith("- ")) {
			if (!inList) {
				html += '<ul class="park-article__list">';
				inList = true;
			}
			html += `<li>${escapeHtml(line.slice(2).trim())}</li>`;
		} else if (line.trim() === "") {
			closeList();
		} else {
			closeList();
			html += `<p>${escapeHtml(line)}</p>`;
		}
	}
	closeList();
	return html;
}

export function initPanels(): void {
	injectStyles();
	const data = readParkData();
	const articlesBySlug = new Map(data.articles.map((a) => [a.slug, a]));
	const contactsById = new Map(data.contacts.map((c) => [c.id, c]));
	const productsById = new Map(data.products.map((p) => [p.id, p]));

	let panelEl: HTMLElement | null = null;
	let destroyGame: (() => void) | null = null;
	let lastFocused: HTMLElement | null = null;

	function dispatch(name: string): void {
		window.dispatchEvent(new CustomEvent(name));
	}

	function closePanel(): void {
		if (!panelEl) return;
		if (destroyGame) {
			try {
				destroyGame();
			} catch {
				// 破棄時のエラーは無視する（パネルは必ず閉じる）
			}
			destroyGame = null;
		}
		panelEl.remove();
		panelEl = null;
		dispatch("park:panel-closed");
		if (lastFocused && document.contains(lastFocused)) lastFocused.focus();
		lastFocused = null;
	}

	function openPanel(
		hall: HallKey,
		title: string,
		bodyHtml: string,
		footHtml: string,
	): HTMLElement {
		closePanel();
		lastFocused =
			document.activeElement instanceof HTMLElement ? document.activeElement : null;
		const wrap = document.createElement("div");
		wrap.className = "park-panel";
		wrap.setAttribute("role", "dialog");
		wrap.setAttribute("aria-modal", "true");
		wrap.setAttribute("aria-label", title);
		wrap.innerHTML = `
			<div class="park-panel__backdrop" data-park-close></div>
			<section class="park-panel__sheet" style="--park-accent: ${HALL_META[hall].accent}">
				<header class="park-panel__head">
					<div class="park-panel__head-text">
						<p class="park-panel__eyebrow">${HALL_META[hall].name}</p>
						<h2 class="park-panel__title"></h2>
					</div>
					<button type="button" class="park-panel__close" data-park-close aria-label="閉じる">✕</button>
				</header>
				<div class="park-panel__body"></div>
				<footer class="park-panel__foot"></footer>
			</section>`;
		(wrap.querySelector(".park-panel__title") as HTMLElement).textContent = title;
		const body = wrap.querySelector(".park-panel__body") as HTMLElement;
		body.innerHTML = bodyHtml;
		const foot = wrap.querySelector(".park-panel__foot") as HTMLElement;
		foot.innerHTML = footHtml;
		wrap.addEventListener("click", (e) => {
			if ((e.target as HTMLElement).closest("[data-park-close]")) closePanel();
		});
		document.body.appendChild(wrap);
		panelEl = wrap;
		dispatch("park:panel-opened");
		const closeBtn = wrap.querySelector(".park-panel__close") as HTMLButtonElement;
		closeBtn.focus();
		return body;
	}

	function openGame(id: string): void {
		const mod: GameModule | undefined = GAME_MODULES[id];
		if (!mod) return;
		const body = openPanel(
			"app",
			mod.title,
			`<p class="park-panel__intro"></p><div class="park-game pg-game--${id}"></div>`,
			`<span class="park-panel__note-link">遊び館のゲームです。登録もログインもいりません。</span>
			 <button type="button" class="btn btn--ghost" data-park-close>ゲームをやめる</button>`,
		);
		(body.querySelector(".park-panel__intro") as HTMLElement).textContent = mod.intro;
		const mount = body.querySelector(".park-game") as HTMLElement;
		destroyGame = mod.mount(mount);
	}

	function openArticle(slug: string): void {
		const article = articlesBySlug.get(slug);
		if (!article) return;
		let bodyHtml = "";
		if (article.linkOnly || article.body.length === 0) {
			bodyHtml = `<p class="park-panel__contact-desc">${escapeHtml(article.description)}</p>
				<div class="park-panel__contact-actions">
					<a class="btn" href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer">noteで開く →</a>
				</div>`;
		} else {
			bodyHtml = `<p class="park-panel__intro">${escapeHtml(article.category)} ・ ${escapeHtml(article.badge)}</p>`;
			bodyHtml += renderArticleBody(article.body);
			if (article.paid) {
				bodyHtml += `<div class="park-panel__paid">
					<p>ここから先は有料（¥300）です。続きはnoteで読めます。</p>
					<a class="btn" href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer">noteで続きを読む（¥300） →</a>
				</div>`;
			}
		}
		const footHtml = `<a class="park-panel__note-link" href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer">noteで読む ↗</a>
			<button type="button" class="btn btn--ghost" data-park-close>読み物館に戻る</button>`;
		openPanel("notes", article.title, bodyHtml, footHtml);
	}

	function openContact(id: string): void {
		const contact = contactsById.get(id);
		if (!contact) return;
		const isX = id === "x";
		const bodyHtml = `<p class="park-panel__contact-desc">${
			isX
				? "X（旧Twitter）でも、ママ目線の子育て・防災・時短の話を発信しています。フォローやリプライはこちらからどうぞ。"
				: "note「ママの情報発信」のトップページです。記事の一覧やマガジン、メンバーシップはこちらからどうぞ。"
		}</p>
			<div class="park-panel__contact-actions">
				<a class="btn" href="${escapeHtml(contact.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(contact.title)}を開く →</a>
			</div>
			<p class="park-panel__contact-note">メッセージを送るには、noteの記事へのコメント、またはXのリプライ・DMをご利用ください。パークの中から直接送るフォームはありません。</p>`;
		const footHtml = `<span class="park-panel__note-link">奥の院の連絡先です。</span>
			<button type="button" class="btn btn--ghost" data-park-close>奥の院に戻る</button>`;
		openPanel("contact", contact.title, bodyHtml, footHtml);
	}

	function openProduct(id: string): void {
		const product = productsById.get(id);
		if (!product) return;
		const bodyHtml = `<img class="park-panel__product-img" src="${escapeHtml(product.image)}" alt="">
			<p class="park-panel__product-price">${escapeHtml(product.badge)}（買い切り）</p>
			<p class="park-panel__contact-desc">${escapeHtml(product.description)}</p>
			<div class="park-panel__product-actions">
				<a class="btn" href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer">BOOTHで買う →</a>
			</div>
			<p class="park-panel__contact-note">購入と決済はBOOTHで行います。買ったあとは、ZIPファイルをダウンロードして解凍し、HTMLファイルをダブルクリックするとブラウザで開けます。</p>`;
		const footHtml = `<span class="park-panel__note-link">おみせの商品です。ダウンロード版・買い切りです。</span>
			<button type="button" class="btn btn--ghost" data-park-close>おみせに戻る</button>`;
		openPanel("shop", product.title, bodyHtml, footHtml);
	}

	/** おみせの入口の案内板「おみせのごあんない」。
	 *  3Dの板は館の外・初期視点から約19mにあり、画面上では読めない大きさに
	 *  しか見えないうえ、館内からは前壁に遮られて見えないため（2026-12-03の
	 *  ライブ確認で見落とされた）、同じ文案をHTMLパネルでも出す。文案は
	 *  計画書（park-shop-plan.md）のまま。 */
	function openShopInfo(): void {
		const bodyHtml = `<p>ママの毎日に、ちょっと楽になる道具を置いています😊</p>
			<p>どれも買い切り。買ったあとはずっと使えます。</p>
			<p>気になるカードの「BOOTHで買う」から、BOOTHのお店へどうぞ。</p>`;
		const footHtml = `<span class="park-panel__note-link">おみせの商品はダウンロード版・買い切りです。購入と決済はBOOTHで行います。</span>
			<button type="button" class="btn btn--ghost" data-park-close>おみせに戻る</button>`;
		openPanel("shop", "おみせのごあんない", bodyHtml, footHtml);
	}

	function openDiet(): void {
		const body = openPanel(
			"contact",
			"産後ダイエット",
			`<p class="park-panel__intro">1日5分、あなたの悩みに合わせたガイド付きルーティンと、やった日の記録・食事の記録ができます。動画ではなくガイド付きルーティンです。</p><div class="park-diet"></div>`,
			`<span class="park-panel__note-link">奥の院のダイエットです。登録もログインもいりません。</span>
			 <button type="button" class="btn btn--ghost" data-park-close>奥の院に戻る</button>`,
		);
		const mount = body.querySelector(".park-diet") as HTMLElement;
		destroyGame = mountDiet(mount);
	}

	// park3d.ts からの開館イベント
	window.addEventListener("park:open-game", (e) => {
		openGame((e as CustomEvent<{ id: string }>).detail.id);
	});
	window.addEventListener("park:open-article", (e) => {
		openArticle((e as CustomEvent<{ slug: string }>).detail.slug);
	});
	window.addEventListener("park:open-contact", (e) => {
		openContact((e as CustomEvent<{ id: string }>).detail.id);
	});
	window.addEventListener("park:open-diet", () => {
		openDiet();
	});
	window.addEventListener("park:open-product", (e) => {
		openProduct((e as CustomEvent<{ id: string }>).detail.id);
	});
	window.addEventListener("park:open-shop-info", () => {
		openShopInfo();
	});
	// 退館したらパネルも閉じる
	window.addEventListener("park:hall-exited", () => closePanel());

	// Escapeはパネルが先に受け取り、館の退館に伝播させない
	window.addEventListener(
		"keydown",
		(e) => {
			if (e.key === "Escape" && panelEl) {
				e.stopPropagation();
				e.preventDefault();
				closePanel();
			}
		},
		true,
	);

	// ディープリンク（/?hall=app&game=kuma-sagashi / ?hall=notes&article=shien-seido / ?hall=shop&product=weaning-meal-maker）
	const params = new URLSearchParams(window.location.search);
	let pendingGame = params.get("game");
	let pendingArticle = params.get("article");
	let pendingProduct = params.get("product");
	if (pendingGame || pendingArticle || pendingProduct) {
		const targetHall: HallKey = pendingGame ? "app" : pendingArticle ? "notes" : "shop";
		const tryOpen = () => {
			// 一度きり：再入館のたびに開き直さないよう、開いたら pending を消す
			if (pendingGame) {
				const id = pendingGame;
				pendingGame = null;
				openGame(id);
			} else if (pendingArticle) {
				const slug = pendingArticle;
				pendingArticle = null;
				openArticle(slug);
			} else if (pendingProduct) {
				const id = pendingProduct;
				pendingProduct = null;
				openProduct(id);
			}
		};
		// すでに目的の館の中（reduced-motionのテレポート等）の場合はすぐ開く
		const currentHall = (
			window as unknown as { __parkHall?: string }
		).__parkHall;
		if (currentHall === targetHall) {
			tryOpen();
		} else {
			window.addEventListener(
				"park:hall-entered",
				(e) => {
					if ((e as CustomEvent<{ id: string }>).detail.id === targetHall) tryOpen();
				},
				{ once: false },
			);
		}
	}

	// おみせのごあんない：おみせへの入館時に自動で表示する
	// （1ページ読み込みにつき1回）。3Dの案内板だけでは初期視点から読めず、
	// 館内からは見えないため、HTMLパネルで確実に目に入るようにする。
	// 商品ディープリンク（?product=）があるときは商品パネルが開くので、
	// こちらは出さない。
	// 表示タイミング：park:hall-entered（歩行の完了＝最大4.5秒後）ではなく
	// park:hall-entering（入館の開始＝クリック直後）で開く。2026-12-03の
	// ライブ確認では、歩行が終わるまでパネルが出ず、スクロールした頃に
	// ようやく表示されるように見えたため。hall-entered でも同じ関数を呼ぶ
	// （フォールバック。先に開いていれば shopInfoShown により何もしない）。
	let shopInfoShown = false;
	function maybeAutoOpenShopInfo(id: string): void {
		if (shopInfoShown) return;
		if (id !== "shop") return;
		if (params.get("product")) return;
		shopInfoShown = true;
		openShopInfo();
	}
	window.addEventListener("park:hall-entering", (e) => {
		maybeAutoOpenShopInfo((e as CustomEvent<{ id: string }>).detail.id);
	});
	window.addEventListener("park:hall-entered", (e) => {
		maybeAutoOpenShopInfo((e as CustomEvent<{ id: string }>).detail.id);
	});
}
