// ファーストビュー検証：トップを開いた直後の画面に3Dキャンバスが収まるか。
// 実機ブラウザが無いため、tokens.css と index.astro の実値から縦方向の
// 積み上げを幾何計算する。全角文字は 1em 幅として行数を数える（保守的に
// 切り上げ）。rem = 16px。
// 判定：キャンバスの上端 < ビューポート高 かつ 下端 <= ビューポート高。
import { readFileSync } from "node:fs";

const REM = 16;
let failures = 0;
function check(name, ok, detail) {
	console.log(`${ok ? "PASS" : "FAIL"}  ${name} — ${detail}`);
	if (!ok) failures++;
}

const tokens = readFileSync("src/styles/tokens.css", "utf8");
const index = readFileSync("src/pages/index.astro", "utf8");

// --- トークンの実値を読む ---
function token(name) {
	const m = tokens.match(new RegExp(`--${name}:\\s*([^;]+);`));
	if (!m) throw new Error(`token --${name} not found`);
	return m[1].trim();
}
const navH = parseFloat(token("nav-height")); // px
const fsLabel = parseFloat(token("font-size-label")) * REM;
const fsLg = parseFloat(token("font-size-lg")) * REM;
const fsSm = parseFloat(token("font-size-sm")) * REM;
const lhSnug = parseFloat(token("leading-snug"));
const lhNormal = parseFloat(token("leading-normal"));
const sp2 = parseFloat(token("spacing-2")) * REM;
const sp3 = parseFloat(token("spacing-3")) * REM;
const sp4 = parseFloat(token("spacing-4")) * REM;
const sp5 = parseFloat(token("spacing-5")) * REM;
const wideW = parseFloat(token("wide-width")); // px

// --font-size-display: clamp(2.25rem, 1.6rem + 2.6vw, 3.5rem)
function displaySize(vw) {
	const v = Math.min(Math.max(2.25 * REM, 1.6 * REM + 0.026 * vw), 3.5 * REM);
	return v;
}
function clampPx(expr, vw) {
	// clamp(a, b, c) — b は rem または rem+vw の形
	const parts = expr.replace(/^clamp\(|\)$/g, "").split(",").map((s) => s.trim());
	const evalPart = (s) => {
		// "3vw" / "1.6rem + 2.6vw" / "2rem" / "64px" に対応
		let total = 0;
		for (const term of s.split("+").map((t) => t.trim())) {
			const m = term.match(/^([\d.]+)(rem|vw|px)$/);
			if (!m) throw new Error(`cannot parse length: ${s}`);
			const v = parseFloat(m[1]);
			total += m[2] === "rem" ? v * REM : m[2] === "vw" ? (v / 100) * vw : v;
		}
		return total;
	};
	return Math.min(Math.max(evalPart(parts[0]), evalPart(parts[1])), evalPart(parts[2]));
}

// --- index.astro の実値を確認 ---
check("park-top の padding", index.includes("padding-block: var(--spacing-5) var(--spacing-4);"), "20px / 16px");
check("ヒーロー画像は .park-top に無い", !/park-top[\s\S]{0,800}hero-park\.jpg/.test(index), "hero は about セクションに移動");
check("hero 画像は遅延読み込み", index.includes('loading="lazy"'), "loading=lazy（ファーストビューの主役は3D）");
check("park-alt は初期状態で非表示", /\.park-alt\s*\{[^}]*display:\s*none/.test(index), ".park-alt { display: none }");
check("park-alt は data-fallback 時のみ表示", /#park-3d\[data-fallback\] ~ \.park-alt\s*\{[^}]*display:\s*block/.test(index), "sibling セレクタで表示");
check("noscript の案内がある", index.includes("<noscript>"), "JS無効時も案内が出る");
check("削除したクラスの残存なし", !/park-hero|park-lead|href="#park"/.test(index), ".park-hero / .park-lead / #park アンカーなし");
check("館に入るボタンは残っている", (index.match(/data-enter-hall/g) || []).length >= 5, "3D下3個 + 紹介2個");

// DOM順序：#park-3d より後に .park-alt があること（~ セレクタの前提）
check(
	"park-alt は #park-3d の後方兄弟",
	index.indexOf('id="park-3d"') < index.indexOf('class="park-alt"'),
	"セレクタの前提が成立",
);

// --- 縦の積み上げ計算 ---
const TITLE = "ママの情報発信パーク"; // 11文字
const SUBTITLE = "知ることから、変わる未来。"; // 13文字
const LEAD = "子どもが遊べる遊び館と、ママのための記事の広場がある、小さなテーマパークです。"; // 41文字

function contentWidth(vw) {
	const margin = clampPx(token("frame-margin"), vw);
	const padding = clampPx(token("frame-padding"), vw);
	const frameW = Math.min(vw - 2 * margin, wideW);
	return frameW - 2 * padding;
}
function lines(chars, fontPx, width) {
	return Math.max(1, Math.ceil((chars * fontPx) / width));
}

function layout(vw, vh) {
	const cw = contentWidth(vw);
	const isMobile = vw <= 640;
	const titlePx = isMobile ? 1.5 * REM : displaySize(vw);
	const eyebrowH = fsLabel * lhSnug;
	const titleH = lines(TITLE.length, titlePx, cw) * titlePx * 1.05;
	const subH = lines(SUBTITLE.length, titlePx, cw) * titlePx * 1.05;
	const leadW = Math.min(cw, 60 * fsLg); // max-width: 60ch（日本語は全角≒1em/字）
	const leadH = lines(LEAD.length, fsLg, leadW) * fsLg * lhNormal;
	const parkTopH = sp5 + (eyebrowH + sp2 + titleH + sp2 + subH + sp3 + leadH) + sp4;
	const canvasTop = navH + parkTopH + sp4; // park-section 上パディング
	const canvasH = isMobile
		? Math.max(Math.min(0.5 * vh, 440), 320)
		: Math.max(Math.min(0.64 * vh, 580), 400);
	const canvasBottom = canvasTop + canvasH;
	const hintH = fsSm * 1.5;
	const hintBottom = canvasBottom + sp3 + hintH;
	const buttonsBottom = hintBottom + sp4 + 40; // ボタン高さの目安
	return { cw, titlePx, titleLines: lines(TITLE.length, titlePx, cw), subLines: lines(SUBTITLE.length, titlePx, cw), leadLines: lines(LEAD.length, fsLg, leadW), parkTopH, canvasTop, canvasH, canvasBottom, hintBottom, buttonsBottom };
}

for (const [vw, vh, label] of [
	[1600, 900, "デスクトップ 1600x900"],
	[390, 844, "モバイル 390x844"],
]) {
	const L = layout(vw, vh);
	console.log(`\n— ${label} —`);
	console.log(`  内容幅 ${L.cw.toFixed(0)}px / タイトル ${L.titlePx.toFixed(0)}px ${L.titleLines}行 / モットー ${L.subLines}行 / リード ${L.leadLines}行`);
	console.log(`  park-top高 ${L.parkTopH.toFixed(0)}px / キャンバス上端 ${L.canvasTop.toFixed(0)}px / 高さ ${L.canvasH.toFixed(0)}px / 下端 ${L.canvasBottom.toFixed(0)}px`);
	console.log(`  ヒント下端 ${L.hintBottom.toFixed(0)}px / 入館ボタン下端 ${L.buttonsBottom.toFixed(0)}px`);
	check(`${label}：キャンバス上端が画面内`, L.canvasTop < vh, `上端 ${L.canvasTop.toFixed(0)}px < ${vh}px`);
	check(`${label}：キャンバス全体がファーストビュー内`, L.canvasBottom <= vh, `下端 ${L.canvasBottom.toFixed(0)}px <= ${vh}px（余裕 ${(vh - L.canvasBottom).toFixed(0)}px）`);
	check(`${label}：タイトルは1行`, L.titleLines === 1, `${L.titleLines}行`);
	check(`${label}：モットーは1行`, L.subLines === 1, `${L.subLines}行`);
}

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
