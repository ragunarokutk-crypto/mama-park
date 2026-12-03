// おみせのごあんないパネルの動的テスト（happy-dom）。
// 2026-12-03のライブ確認で3Dの案内板が見落とされたため、同じ文案のHTML
// パネル（openShopInfo）を初回入館時に自動表示する。ここでは以下を確認する：
//   (1) 他の館への入館ではパネルは開かない
//   (2) おみせへの初回入館で「おみせのごあんない」パネルが自動で開く
//       （タイトル・3文・フッターの文言）
//   (3) 2回目の入館では自動で開かない（1ページ読み込みにつき1回）
//   (4) park:open-shop-info（3Dの板のクリック）でもパネルが開く
//   (5) 商品ディープリンク（?product=）があるときは商品パネルが優先され、
//       ごあんないパネルは自動で開かない
//   (6) 入館の開始（park:hall-entering）でパネルがすぐ開く
//       （2026-12-03のライブ確認では、歩行の完了＝最大4.5秒後の
//       park:hall-entered でしか開かず、スクロールした頃にようやく表示
//       されるように見えたため。入館の開始＝クリック直後に開くこと。）
//       その後の park:hall-entered で2重に開かないこと、他の館・
//       ?product= 付きでは開かないことも確認する。
// 前提: dev サーバーが http://localhost:4321 で動いていること（npm run dev）。
// 実行: node tmp/test-shop-info.mjs （exit 1 = 失敗）
// 備考: WebGL（3Dのレイキャスト自体）は happy-dom には無いため、3D側の
//   クリック→イベントの識別子チェーンは tmp/verify-shop.mjs で別途検証している。
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";

const DEV_URL = "http://localhost:4321/";
const root = new URL("..", import.meta.url);
const failures = [];
function check(cond, msg) {
	console.log(`  ${cond ? "OK  " : "FAIL"} ${msg}`);
	if (!cond) failures.push(msg);
}

const SENTENCES = [
	"ママの毎日に、ちょっと楽になる道具を置いています😊",
	"どれも買い切り。買ったあとはずっと使えます。",
	"気になるカードの「BOOTHで買う」から、BOOTHのお店へどうぞ。",
];

console.log("== 準備：park-panels.ts をバンドル ==");
try {
	execFileSync(
		"./node_modules/.bin/esbuild",
		[
			"src/scripts/park-panels.ts",
			"--bundle",
			"--format=esm",
			"--outfile=tmp/park-panels.bundle.mjs",
			"--log-level=warning",
		],
		{ cwd: root, stdio: "pipe" },
	);
	console.log("  OK   バンドル作成（tmp/park-panels.bundle.mjs）");
} catch (e) {
	console.log("  FAIL バンドルに失敗", e.message);
	process.exit(1);
}

console.log("\n== 準備：dev サーバーから park-data を取得 ==");
let parkData;
try {
	const res = await fetch(DEV_URL);
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	const html = await res.text();
	const m = html.match(/id="park-data"[^>]*>(.*?)<\/div>/s);
	if (!m) throw new Error("park-data が見つからない");
	parkData = JSON.parse(
		m[1]
			.replace(/&quot;/g, '"')
			.replace(/&amp;/g, "&")
			.replace(/&lt;/g, "<")
			.replace(/&gt;/g, ">")
			.replace(/&#x27;/g, "'"),
	);
	console.log(`  OK   商品 ${parkData.products.length}件を取得`);
} catch (e) {
	console.log(`  FAIL dev サーバーから park-data を取れない（${e.message}）。npm run dev を起動してから再実行。`);
	process.exit(1);
}

let bundleN = 0;
async function setup(url) {
	const window = new Window({ url });
	const { document } = window;
	for (const key of [
		"window",
		"document",
		"CustomEvent",
		"Event",
		"MouseEvent",
		"KeyboardEvent",
		"HTMLElement",
		"Element",
		"Node",
		"localStorage",
	]) {
		try {
			globalThis[key] = window[key];
		} catch {
			// Node 24 では navigator 等が読み取り専用のため、必要なものだけ代入する
		}
	}
	const dataEl = document.createElement("div");
	dataEl.id = "park-data";
	dataEl.textContent = JSON.stringify(parkData);
	document.body.appendChild(dataEl);
	bundleN++;
	const { initPanels } = await import(`./park-panels.bundle.mjs?v=${bundleN}`);
	initPanels();
	return { window, document };
}
function enterHall(window, document, id) {
	window.dispatchEvent(new window.CustomEvent("park:hall-entered", { detail: { id } }));
	return document.querySelector(".park-panel");
}
function enterHallStarting(window, document, id) {
	window.dispatchEvent(new window.CustomEvent("park:hall-entering", { detail: { id } }));
	return document.querySelector(".park-panel");
}
function closePanel(document, window) {
	const btn = document.querySelector(".park-panel__close");
	if (btn) btn.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
}
function panelText(panel) {
	return panel ? panel.textContent ?? "" : "";
}

console.log("\n== (1) 他の館への入館ではパネルは開かない ==");
{
	const { window, document } = await setup(DEV_URL);
	const panel = enterHall(window, document, "app");
	check(!panel, "遊び館への入館でパネルが開かない");
}

console.log("\n== (2) おみせへの初回入館でごあんないパネルが自動で開く ==");
{
	const { window, document } = await setup(DEV_URL);
	const panel = enterHall(window, document, "shop");
	check(!!panel, "パネルが開いた");
	if (panel) {
		const title = panel.querySelector(".park-panel__title")?.textContent ?? "";
		const eyebrow = panel.querySelector(".park-panel__eyebrow")?.textContent ?? "";
		const body = panel.querySelector(".park-panel__body")?.textContent ?? "";
		const foot = panel.querySelector(".park-panel__foot")?.textContent ?? "";
		check(title === "おみせのごあんない", `タイトルが「おみせのごあんない」（${title}）`);
		check(eyebrow === "おみせ", `見出しが「おみせ」（${eyebrow}）`);
		for (const s of SENTENCES) {
			check(body.includes(s), `本文に文案がある: ${s.slice(0, 12)}…`);
		}
		check(foot.includes("おみせに戻る"), "フッターに「おみせに戻る」ボタンがある");
		check(foot.includes("ダウンロード版・買い切り"), "フッターにダウンロード版・買い切りの注記がある");
		closePanel(document, window);
		check(!document.querySelector(".park-panel"), "閉じるボタンでパネルが閉じる");

		console.log("\n== (3) 2回目の入館では自動で開かない ==");
		const panel2 = enterHall(window, document, "shop");
		check(!panel2, "2回目の入館でパネルが開かない（1回だけ）");

		console.log("\n== (4) park:open-shop-info（板のクリック）でも開く ==");
		window.dispatchEvent(new window.CustomEvent("park:open-shop-info"));
		const panel3 = document.querySelector(".park-panel");
		check(!!panel3, "パネルが開いた");
		if (panel3) {
			const title3 = panel3.querySelector(".park-panel__title")?.textContent ?? "";
			check(title3 === "おみせのごあんない", `タイトルが「おみせのごあんない」（${title3}）`);
			closePanel(document, window);
		}
	}
}

console.log("\n== (5) 商品ディープリンクがあるときは商品パネルが優先される ==");
{
	const { window, document } = await setup(`${DEV_URL}?hall=shop&product=weaning-meal-maker`);
	const panel = enterHall(window, document, "shop");
	check(!!panel, "パネルが開いた");
	if (panel) {
		const title = panel.querySelector(".park-panel__title")?.textContent ?? "";
		check(title.includes("離乳食"), `商品パネルが開いた（${title.slice(0, 20)}…）`);
		check(title !== "おみせのごあんない", "ごあんないパネルは自動で開かない");
		const link = panel.querySelector(".park-panel__product-actions a");
		check(
			!!link && link.getAttribute("href") === "https://mama-no-joho.booth.pm/items/9289495",
			"「BOOTHで買う」が正しい商品ページ（items/9289495）",
		);
		closePanel(document, window);
	}
}

console.log("\n== (6) 入館の開始（park:hall-entering）ですぐ開く ==");
{
	const { window, document } = await setup(DEV_URL);
	const panel = enterHallStarting(window, document, "shop");
	check(!!panel, "入館の開始でパネルが開いた（歩行の完了を待たない）");
	if (panel) {
		const title = panel.querySelector(".park-panel__title")?.textContent ?? "";
		check(title === "おみせのごあんない", `タイトルが「おみせのごあんない」（${title}）`);
		check(document.querySelectorAll(".park-panel").length === 1, "パネルは1枚だけ");
		const panelAfterEntered = enterHall(window, document, "shop");
		check(
			!!panelAfterEntered && document.querySelectorAll(".park-panel").length === 1,
			"その後の park:hall-entered で2重に開かない",
		);
		closePanel(document, window);
		check(!document.querySelector(".park-panel"), "閉じるボタンでパネルが閉じる");
		const panel2 = enterHallStarting(window, document, "shop");
		check(!panel2, "2回目の入館の開始では自動で開かない（1回だけ）");
	}
}
{
	const { window, document } = await setup(DEV_URL);
	const panel = enterHallStarting(window, document, "app");
	check(!panel, "他の館の入館の開始ではパネルが開かない");
}
{
	const { window, document } = await setup(`${DEV_URL}?hall=shop&product=weaning-meal-maker`);
	const panel = enterHallStarting(window, document, "shop");
	check(!panel, "?product= 付きの入館の開始ではごあんないパネルは開かない");
	const panel2 = enterHall(window, document, "shop");
	const title2 = panel2?.querySelector(".park-panel__title")?.textContent ?? "";
	check(title2.includes("離乳食"), `その後の入館の完了で商品パネルが開いた（${title2.slice(0, 20)}…）`);
}

console.log(failures.length ? `\nRESULT: FAIL (${failures.length}件)` : "\nRESULT: PASS");
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
