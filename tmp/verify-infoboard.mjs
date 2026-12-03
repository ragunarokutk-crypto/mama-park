// おみせのごあんない板の検証。
// 背景：2026-12-03のライブ確認で、入口の「おみせのごあんない」パネルが
// 見つからなかった。原因はコードのバグではなく、板が初期視点から約19m先に
// あって画面上で読めない大きさ（タイトル約4px）だったこと、館内からは前壁に
// 遮られて見えないこと、キャンバステクスチャのためページ内検索に出ないこと。
// 修正：板を2.4x1.8m・文字を80px/46px・太字・濃色にし、同じ文案のHTML
// パネル（openShopInfo）を入館の開始時（park:hall-entering）に自動表示する
// （park-panels.ts）。このスクリプトは以下を確認する：
//   (1) makeInfoBoardTextureの実コードが例外なく動き、タイトル＋3文を描く
//   (2) 描いた文字がキャンバス内に収まる（横・縦とも余白つき）
//   (3) 板の表面が初期視点・参道の方向を向いている
//   (4) 板の前2m・参道から6mで文字が判読できる大きさである
//       （初期視点19mでは読めないのが当然で、板は近づいて読むもの。
//       初期視点での情報はHTMLパネルが担う。旧版の「初期視点で板幅>55px」
//       という判定は、幅62pxでも文字が約5pxにしかならず読めないため廃止）
//   (5) HTMLパネル側に計画書どおりの文案がある
//   (6) 立てかんばんの副題「ママのお店はこちら」がテクスチャ内で切れていない
//   (7) パネルの表示タイミング：入館の開始（park:hall-entering）で開く
// 実行: node tmp/verify-infoboard.mjs （exit 1 = 失敗）
import * as THREE from "three";
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const src = readFileSync(new URL("../src/scripts/park3d.ts", import.meta.url), "utf8");
const panelsSrc = readFileSync(new URL("../src/scripts/park-panels.ts", import.meta.url), "utf8");

let failures = [];
function check(cond, msg) {
	console.log(`  ${cond ? "OK  " : "FAIL"} ${msg}`);
	if (!cond) failures.push(msg);
}

const SENTENCES = [
	"ママの毎日に、ちょっと楽になる道具を置いています😊",
	"どれも買い切り。買ったあとはずっと使えます。",
	"気になるカードの「BOOTHで買う」から、BOOTHのお店へどうぞ。",
];

// ---- テクスチャ描画の実コードをスタブ付きで実行 ----
// measureText は文字種で幅を変える（日本語・絵文字は全角1em、ASCIIは0.55em）。
// 旧版の text.length × px では "BOOTH" を過大評価していた。
function charWidthEm(ch) {
	const cp = ch.codePointAt(0);
	if (cp >= 0x20 && cp <= 0x7e) return 0.55;
	return 1.0;
}
function measureWidth(text, px) {
	let em = 0;
	for (const ch of text) em += charWidthEm(ch);
	return em * px;
}
function fontPx(font) {
	const m = /(\d+)px/.exec(font);
	return m ? Number(m[1]) : 44;
}
const fillTextCalls = [];
function makeCtx() {
	const ctx = {
		fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "", textBaseline: "",
		beginPath() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {},
		roundRect() {},
		fillText(text, x, y) {
			fillTextCalls.push({ text, x, y, font: ctx.font, align: ctx.textAlign });
		},
		measureText(text) {
			return { width: measureWidth(text, fontPx(ctx.font)) };
		},
	};
	return ctx;
}
const fakeCanvas = { width: 0, height: 0, getContext: () => makeCtx() };
globalThis.document = { createElement: () => fakeCanvas };

function extractFn(name) {
	const start = src.indexOf(`function ${name}(`);
	if (start < 0) throw new Error(`not found: ${name}`);
	let i = src.indexOf("{", start);
	let depth = 0;
	for (; i < src.length; i++) {
		if (src[i] === "{") depth++;
		else if (src[i] === "}") { depth--; if (depth === 0) break; }
	}
	return src.slice(start, i + 1);
}
// TSの型注釈だけを落とす。素朴な `: Type` 置換は三項演算子
// （`sub ? 150 : 182` の `: 182`）まで消してしまうため、
// 引数・宣言・戻り値の位置に限定する。
const stripTypes = (s) =>
	s
		.replace(/([(,]\s*[A-Za-z_$][\w$]*)\??\s*:\s*[A-Za-z0-9_<>\[\].|]+/g, "$1")
		.replace(/\b(const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*[A-Za-z0-9_<>\[\].|]+/g, "$1 $2")
		.replace(/\)\s*:\s*[A-Za-z0-9_<>\[\].|]+(?=\s*\{)/g, ")")
		.replace(/"2d"\)!/g, '"2d")');
const boardFnSrc = stripTypes(extractFn("makeInfoBoardTexture"));
const boardFn = new Function(
	"THREE",
	"document",
	`${stripTypes(extractFn("wrapText"))}\n${boardFnSrc}\nreturn makeInfoBoardTexture("#b6542f");`,
);

console.log("== (1) テクスチャ：タイトル＋3文が描かれるか ==");
let tex = null;
try {
	tex = boardFn(THREE, globalThis.document);
	check(true, "makeInfoBoardTexture が例外なく実行できる");
} catch (e) {
	check(false, `makeInfoBoardTexture が例外なく実行できる（${e.message}）`);
}
const drawn = fillTextCalls.map((c) => c.text).join("");
check(fillTextCalls.some((c) => c.text === "おみせのごあんない"), "タイトル「おみせのごあんない」が描かれる");
for (const s of SENTENCES) {
	check(drawn.includes(s), `本文が描かれる: ${s.slice(0, 12)}…`);
}
const titleCall = fillTextCalls.find((c) => c.text === "おみせのごあんない");
check(titleCall && fontPx(titleCall.font) >= 80, `タイトルが大きい（${titleCall ? fontPx(titleCall.font) : "?"}px >= 80px）`);
const bodyCalls = fillTextCalls.filter((c) => c.text !== "おみせのごあんない");
check(
	bodyCalls.length > 0 && bodyCalls.every((c) => fontPx(c.font) >= 44),
	`本文が大きい（${bodyCalls.map((c) => fontPx(c.font)).join(",")}px >= 44px）`,
);

console.log("== (2) テクスチャ：文字がキャンバス内に収まるか ==");
const canvasW = Number(/canvas\.width = (\d+);/.exec(boardFnSrc)?.[1] ?? 800);
const canvasH = Number(/canvas\.height = (\d+);/.exec(boardFnSrc)?.[1] ?? 600);
let fitOk = true;
for (const c of fillTextCalls) {
	const w = measureWidth(c.text, fontPx(c.font));
	const x0 = c.align === "center" ? c.x - w / 2 : c.x;
	const x1 = c.align === "center" ? c.x + w / 2 : c.x + w;
	const ok = x0 >= 16 && x1 <= canvasW - 16;
	if (!ok) {
		fitOk = false;
		console.log(`    はみ出し: 「${c.text.slice(0, 12)}…」x ${x0.toFixed(0)}..${x1.toFixed(0)} (canvas ${canvasW})`);
	}
}
check(fitOk, "すべての行がキャンバス内に収まる（左右16px以上の余白）");
const maxY = Math.max(...fillTextCalls.map((c) => c.y + fontPx(c.font) * 0.3));
check(maxY < canvasH, `最も下の文字の下端 y=${maxY.toFixed(0)} がキャンバス高さ ${canvasH} に収まる`);

// ---- (3)(4) 幾何：向きと判読できる距離での大きさ ----
console.log("== (3)(4) 幾何：向きと判読できる距離での大きさ ==");
const HOME_POS = [0, 8, 20];
const HOME_TARGET = [0, 2, -5];
function fovForAspect(a) {
	if (a >= 1.6) return 55;
	if (a >= 1.2) return 58;
	if (a >= 0.9) return 64;
	if (a >= 0.7) return 70;
	return 76;
}
// 板のワールド行列（館 [6.5,0,0] rotY -0.79 × 板ローカル (2.4,0,2.45) rotY 0.3）。
// 板の大きさ・中心高さは infoBoard の生成箇所から読む（2.4x1.8m、中心 y=1.4）。
// 注意：ファイル内に BoxGeometry(..., 0.08) は他にもあるため、infoBoard の
// 生成行に絞って抽出する（先頭マッチだと提灯の 0.08x0.35 を拾ってしまう）。
const boardGeo = /infoBoard = new THREE\.Mesh\(\s*new THREE\.BoxGeometry\(([\d.]+), ([\d.]+), 0\.08\)/.exec(src);
const BOARD_W = Number(boardGeo?.[1] ?? 2.4);
const BOARD_H = Number(boardGeo?.[2] ?? 1.8);
const BOARD_CY = Number(/infoBoard\.position\.y = ([\d.]+);/.exec(src)?.[1] ?? 1.4);
const hallM = new THREE.Matrix4().compose(
	new THREE.Vector3(6.5, 0, 0),
	new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.79, 0)),
	new THREE.Vector3(1, 1, 1),
);
const boardM = hallM.clone().multiply(
	new THREE.Matrix4().compose(
		new THREE.Vector3(2.4, 0, 2.45),
		new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3, 0)),
		new THREE.Vector3(1, 1, 1),
	),
);
const boardCenter = new THREE.Vector3(0, BOARD_CY, 0.04).applyMatrix4(boardM);
const normal = new THREE.Vector3(0, 0, 1).applyMatrix4(
	new THREE.Matrix4().extractRotation(boardM),
);
const toCam = new THREE.Vector3(...HOME_POS).sub(boardCenter).normalize();
check(normal.dot(toCam) > 0.5, `板の表面が初期視点を向いている（内積 ${normal.dot(toCam).toFixed(2)}）`);
// 板面上の文字の高さ（ワールドm）：タイトル 88px/600 × 板高、本文 46px/600 × 板高。
const titleH = (titleCall ? fontPx(titleCall.font) : 88) / canvasH * BOARD_H;
const bodyH = (bodyCalls[0] ? fontPx(bodyCalls[0].font) : 46) / canvasH * BOARD_H;
function charPxAt(distance, charH, screenW = 1080, screenH = 720) {
	const aspect = screenW / screenH;
	const cam = new THREE.PerspectiveCamera(fovForAspect(aspect), aspect, 0.1, 120);
	cam.position.copy(boardCenter).addScaledVector(normal, distance);
	cam.lookAt(boardCenter);
	cam.updateMatrixWorld(true);
	const top = new THREE.Vector3(0, BOARD_CY + charH / 2, 0.04).applyMatrix4(boardM).project(cam);
	const bottom = new THREE.Vector3(0, BOARD_CY - charH / 2, 0.04).applyMatrix4(boardM).project(cam);
	return Math.abs(top.y - bottom.y) / 2 * screenH;
}
for (const [d, tMin, bMin] of [[2, 60, 25], [6, 20, 10]]) {
	const t = charPxAt(d, titleH);
	const b = charPxAt(d, bodyH);
	console.log(`    板の前 ${d}m：タイトル ${t.toFixed(0)}px・本文 ${b.toFixed(0)}px`);
	check(t >= tMin, `板の前 ${d}mでタイトルが読める（${t.toFixed(0)}px >= ${tMin}px）`);
	check(b >= bMin, `板の前 ${d}mで本文が読める（${b.toFixed(0)}px >= ${bMin}px）`);
}
{
	// 参考：初期視点では読めないのが当然（板は近づいて読むもの）。
	// 初期視点での情報はHTMLパネルが担う。
	const aspect = 1080 / 512;
	const cam = new THREE.PerspectiveCamera(fovForAspect(aspect), aspect, 0.1, 120);
	cam.position.set(...HOME_POS);
	cam.lookAt(new THREE.Vector3(...HOME_TARGET));
	cam.updateMatrixWorld(true);
	const pts = [];
	for (const dx of [-BOARD_W / 2, BOARD_W / 2]) for (const dy of [-BOARD_H / 2, BOARD_H / 2]) {
		pts.push(new THREE.Vector3(dx, BOARD_CY + dy, 0.04).applyMatrix4(boardM).project(cam));
	}
	const xs = pts.map((p) => (p.x * 0.5 + 0.5) * 1080);
	const pw = Math.max(...xs) - Math.min(...xs);
	console.log(`    参考：初期視点19mでの板の幅 ${pw.toFixed(0)}px（読めないのが当然。HTMLパネルが担う）`);
}

// ---- (5) HTMLパネル側の文案 ----
console.log("== (5) HTMLパネル：計画書どおりの文案か ==");
check(panelsSrc.includes("おみせのごあんない"), "park-panels.ts にタイトル「おみせのごあんない」がある");
for (const s of SENTENCES) {
	check(panelsSrc.includes(s), `park-panels.ts に文案がある: ${s.slice(0, 12)}…`);
}

// ---- (6) 立てかんばんの副題がテクスチャ内で切れていないか ----
console.log("== (6) 立てかんばんの副題 ==");
fillTextCalls.length = 0;
const signFnSrc = stripTypes(extractFn("makeSignTexture"));
const signFn = new Function(
	"THREE",
	"document",
	`${signFnSrc}\nreturn makeSignTexture("おみせ", "#b6542f", "ママのお店はこちら");`,
);
try {
	signFn(THREE, globalThis.document);
	check(true, "makeSignTexture が例外なく実行できる");
} catch (e) {
	check(false, `makeSignTexture が例外なく実行できる（${e.message}）`);
}
const subCall = fillTextCalls.find((c) => c.text === "ママのお店はこちら");
if (subCall) {
	const w = measureWidth(subCall.text, fontPx(subCall.font));
	const x0 = subCall.x - w / 2;
	const x1 = subCall.x + w / 2;
	console.log(`    副題「ママのお店はこちら」幅 ${w.toFixed(0)}px、x ${x0.toFixed(0)}..${x1.toFixed(0)} (canvas 640)`);
	check(x0 >= 40 && x1 <= 600, "副題が両端40px以上の余白つきで収まる（端で切れない）");
} else {
	check(false, "副題「ママのお店はこちら」が描かれる");
}

// ---- (7) パネルの表示タイミング：入館の開始で開く ----
console.log("== (7) パネルの表示タイミング ==");
check(src.includes('"park:hall-entering"'), "park3d.ts が park:hall-entering を送る");
check(
	/enterHall\(id: HallId\) \{[\s\S]*?dispatchHallEvent\("park:hall-entering", id\);[\s\S]*?startWalk\(/.test(src),
	"enterHall が歩行の開始前に park:hall-entering を送る",
);
check(
	/teleportIntoRoom\(id: HallId\) \{[\s\S]*?dispatchHallEvent\("park:hall-entering", id\);[\s\S]*?dispatchHallEvent\("park:hall-entered", id\);/.test(src),
	"teleportIntoRoom が park:hall-entering を送る",
);
check(panelsSrc.includes('"park:hall-entering"'), "park-panels.ts が park:hall-entering を受け取る");
check(
	/maybeAutoOpenShopInfo/.test(panelsSrc) && /"park:hall-entered"/.test(panelsSrc),
	"park-panels.ts が hall-entering と hall-entered の両方で自動表示する（フォールバック付き）",
);
check(panelsSrc.includes("shopInfoShown"), "1ページ読み込みにつき1回だけ自動表示する");

console.log(failures.length ? `\nRESULT: FAIL (${failures.length}件)` : "\nRESULT: PASS");
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
