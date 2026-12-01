// 記事カードのクリック→パネル表示を happy-dom で検証する（不具合1の動的テスト）。
// park3d.ts のクリック経路は「カードの itemId（= park-data の記事 id）」を
// park:open-article イベントの slug にして park-panels.ts に渡す。ここでは
// 実際の dev サーバーから park-data を取ってきて、park-panels.ts の
// initPanels() を起動し、イベントを送ってパネルが開くことを確認する。
// 前提: dev サーバーが http://localhost:4321 で動いていること
//       （npm run dev）。バンドルは esbuild で作る。
// 実行: node tmp/test-article-panel.mjs （exit 1 = 失敗）
// 備考: WebGL（3Dのレイキャスト自体）は happy-dom には無いため、
//   3D側の識別子チェーンは tmp/verify-article-cards.mjs で別途検証している。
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
	console.log(`  OK   記事 ${parkData.articles.length}件を取得`);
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

function openArticle(slug) {
	window.dispatchEvent(new window.CustomEvent("park:open-article", { detail: { slug } }));
	return document.querySelector(".park-panel");
}
function closePanel() {
	const btn = document.querySelector(".park-panel__close");
	if (btn) btn.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
}

console.log("\n== (1) 有料記事 ouchiasobi が開き、本文と有料案内が出るか ==");
let panel = openArticle("ouchiasobi");
check(!!panel, "パネルが開いた");
if (panel) {
	const title = panel.querySelector(".park-panel__title")?.textContent ?? "";
	const body = panel.querySelector(".park-panel__body")?.textContent ?? "";
	check(title.includes("おうち遊び"), `タイトルが記事のもの（${title.slice(0, 20)}…）`);
	check(body.includes("おりがみ"), "本文が表示されている（おりがみ）");
	check(body.includes("ここから先は有料"), "有料案内「ここから先は有料」が出ている");
	check(body.includes("¥300"), "有料案内に ¥300 が出ている");
	const noteLink = panel.querySelector(".park-panel__note-link");
	check(!!noteLink && noteLink.getAttribute("href")?.includes("n9f3128ddedc4"), "noteへのリンクがある");
	closePanel();
	check(!document.querySelector(".park-panel"), "閉じるボタンでパネルが閉じる");
}

console.log("\n== (2) 無料記事 osechi が開き、有料案内が出ないか ==");
panel = openArticle("osechi");
check(!!panel, "パネルが開いた");
if (panel) {
	const body = panel.querySelector(".park-panel__body")?.textContent ?? "";
	check(body.length > 500, `本文が表示されている（${body.length}文字）`);
	check(!body.includes("ここから先は有料"), "有料案内が出ていない");
	closePanel();
}

console.log("\n== (3) 本文なし記事 honne-nikki（linkOnly）が落ちないか ==");
panel = openArticle("honne-nikki");
check(!!panel, "パネルが開いた");
if (panel) {
	const body = panel.querySelector(".park-panel__body")?.textContent ?? "";
	check(body.includes("noteで開く") || body.length > 0, "説明文またはnoteへの案内が出ている");
	closePanel();
}

console.log("\n== (4) 存在しない slug ではパネルが開かないか ==");
panel = openArticle("no-such-article");
check(!panel, "パネルが開かない（想定どおり）");

console.log(failures.length ? `\nRESULT: FAIL (${failures.length}件)` : "\nRESULT: PASS");
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
