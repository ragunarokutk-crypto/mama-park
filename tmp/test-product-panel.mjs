// 商品カードのクリック→パネル表示を happy-dom で検証する（おみせの動的テスト）。
// park3d.ts のクリック経路は「カードの itemId（= park-data の商品 id）」を
// park:open-product イベントの id にして park-panels.ts に渡す。ここでは
// 実際の dev サーバーから park-data を取ってきて、park-panels.ts の
// initPanels() を起動し、イベントを送ってパネルが開くことを確認する。
// 前提: dev サーバーが http://localhost:4321 で動いていること
//       （npm run dev）。バンドルは esbuild で作る。
// 実行: node tmp/test-product-panel.mjs （exit 1 = 失敗）
// 備考: WebGL（3Dのレイキャスト自体）は happy-dom には無いため、
//   3D側の識別子チェーンは tmp/verify-shop.mjs で別途検証している。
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

console.log("\n== 準備：happy-dom に park-data を載せて initPanels() ==");
const window = new Window({ url: DEV_URL });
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
const { initPanels } = await import("./park-panels.bundle.mjs");
initPanels();
console.log("  OK   initPanels() 完了");

function openProduct(id) {
	window.dispatchEvent(new window.CustomEvent("park:open-product", { detail: { id } }));
	return document.querySelector(".park-panel");
}
function closePanel() {
	const btn = document.querySelector(".park-panel__close");
	if (btn) btn.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
}

console.log("\n== (1) 離乳食・幼児食 献立メーカー（¥980）が開き、BOOTHリンクが正しいか ==");
let panel = openProduct("weaning-meal-maker");
check(!!panel, "パネルが開いた");
if (panel) {
	const title = panel.querySelector(".park-panel__title")?.textContent ?? "";
	const price = panel.querySelector(".park-panel__product-price")?.textContent ?? "";
	const desc = panel.querySelector(".park-panel__contact-desc")?.textContent ?? "";
	const img = panel.querySelector(".park-panel__product-img");
	const link = panel.querySelector(".park-panel__product-actions a");
	check(title.includes("離乳食"), `タイトルが商品のもの（${title.slice(0, 20)}…）`);
	check(price.includes("¥980") && price.includes("買い切り"), `価格が ¥980（買い切り）（${price}）`);
	check(desc.length > 0, `ひとこと説明が出ている（${desc.slice(0, 20)}…）`);
	check(!!img && img.getAttribute("src") === "/assets/booth/weaning-meal-maker.jpg", "カバー画像が商品のもの");
	check(
		!!link && link.getAttribute("href") === "https://mama-no-joho.booth.pm/items/9289495",
		"「BOOTHで買う」が正しい商品ページ（items/9289495）",
	);
	check(link?.getAttribute("target") === "_blank", "リンクが新しいタブで開く（target=_blank）");
	check(link?.textContent?.includes("BOOTHで買う"), "ボタン文言が「BOOTHで買う」");
	closePanel();
	check(!document.querySelector(".park-panel"), "閉じるボタンでパネルが閉じる");
}

console.log("\n== (2) 防災・備蓄チェック（¥680）が開き、BOOTHリンクが正しいか ==");
panel = openProduct("disaster-stock-check");
check(!!panel, "パネルが開いた");
if (panel) {
	const price = panel.querySelector(".park-panel__product-price")?.textContent ?? "";
	const link = panel.querySelector(".park-panel__product-actions a");
	check(price.includes("¥680"), `価格が ¥680（${price}）`);
	check(
		!!link && link.getAttribute("href") === "https://mama-no-joho.booth.pm/items/9289525",
		"「BOOTHで買う」が正しい商品ページ（items/9289525）",
	);
	closePanel();
}

console.log("\n== (3) 全10本の「BOOTHで買う」がそれぞれ正しい商品ページか ==");
let allOk = true;
for (const p of parkData.products) {
	const pl = openProduct(p.id);
	if (!pl) {
		console.log(`  FAIL ${p.id}: パネルが開かない`);
		allOk = false;
		continue;
	}
	const link = pl.querySelector(".park-panel__product-actions a");
	const ok = !!link && link.getAttribute("href") === p.url;
	console.log(`  ${ok ? "OK  " : "FAIL"} ${p.id}: ${link?.getAttribute("href") ?? "リンクなし"} （期待 ${p.url}）`);
	if (!ok) allOk = false;
	closePanel();
}
check(allOk, "全10本のリンクが正しい");

console.log("\n== (4) 存在しない id ではパネルが開かないか ==");
panel = openProduct("no-such-product");
check(!panel, "パネルが開かない（想定どおり）");

console.log(failures.length ? `\nRESULT: FAIL (${failures.length}件)` : "\nRESULT: PASS");
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
