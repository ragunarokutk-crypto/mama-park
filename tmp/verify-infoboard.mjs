// おみせのごあんない板の検証。
// 背景：2026-12-03のライブ確認で、入口の「おみせのごあんない」パネルが
// 見つからなかった。原因はコードのバグではなく、板が初期視点から約19m先に
// あって画面上で読めない大きさ（タイトル約4px）だったこと、館内からは前壁に
// 遮られて見えないこと、キャンバステクスチャのためページ内検索に出ないこと。
// 修正：板を2.0x1.5mに大型化し、同じ文案のHTMLパネルを初回入館時に自動表示
// する（park-panels.tsのopenShopInfo）。このスクリプトは以下を確認する：
//   (1) makeInfoBoardTextureの実コードが例外なく動き、タイトル＋3文を描く
//   (2) 描いた文字がキャンバス内に収まる
//   (3) 板の表面が初期視点を向いている
//   (4) 初期視点での板の画面サイズが大型化で広がっている
//   (5) HTMLパネル側に計画書どおりの文案がある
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

// ---- (1)(2) テクスチャ描画の実コードをスタブ付きで実行 ----
const fillTextCalls = [];
function makeCtx() {
	const ctx = {
		fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "", textBaseline: "",
		beginPath() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {},
		roundRect() {},
		fillText(text, x, y) { fillTextCalls.push({ text, x, y, font: ctx.font }); },
		measureText(text) {
			const m = /(\d+)px/.exec(ctx.font);
			const px = m ? Number(m[1]) : 44;
			return { width: text.length * px };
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
const stripTypes = (s) =>
	s.replace(/: [A-Za-z0-9_<>\[\].]+/g, "").replace(/"2d"\)!/g, '"2d")');
const boardFnSrc = stripTypes(extractFn("makeInfoBoardTexture"));
const fn = new Function(
	"THREE",
	"document",
	`${stripTypes(extractFn("wrapText"))}\n${boardFnSrc}\nreturn makeInfoBoardTexture("#b6542f");`,
);

console.log("== (1) テクスチャ：タイトル＋3文が描かれるか ==");
let tex = null;
try {
	tex = fn(THREE, globalThis.document);
	check(true, "makeInfoBoardTexture が例外なく実行できる");
} catch (e) {
	check(false, `makeInfoBoardTexture が例外なく実行できる（${e.message}）`);
}
const drawn = fillTextCalls.map((c) => c.text).join("");
check(fillTextCalls.some((c) => c.text === "おみせのごあんない"), "タイトル「おみせのごあんない」が描かれる");
for (const s of SENTENCES) {
	check(drawn.includes(s), `本文が描かれる: ${s.slice(0, 12)}…`);
}
console.log("== (2) テクスチャ：文字がキャンバス内に収まるか ==");
const canvasH = Number(/canvas\.height = (\d+);/.exec(boardFnSrc)?.[1] ?? 600);
const maxY = Math.max(...fillTextCalls.map((c) => c.y));
check(maxY < canvasH, `最も下の文字 y=${maxY} がキャンバス高さ ${canvasH} に収まる`);

// ---- (3)(4) 幾何：向きと画面サイズ ----
console.log("== (3)(4) 幾何：向きと初期視点での大きさ ==");
const HOME_POS = [0, 8, 20];
const HOME_TARGET = [0, 2, -5];
function fovForAspect(a) {
	if (a >= 1.6) return 55;
	if (a >= 1.2) return 58;
	if (a >= 0.9) return 64;
	if (a >= 0.7) return 70;
	return 76;
}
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
const boardCenter = new THREE.Vector3(0, 1.25, 0).applyMatrix4(boardM);
const normal = new THREE.Vector3(0, 0, 1).applyMatrix4(
	new THREE.Matrix4().extractRotation(boardM),
);
const toCam = new THREE.Vector3(...HOME_POS).sub(boardCenter).normalize();
check(normal.dot(toCam) > 0.5, `板の表面が初期視点を向いている（内積 ${normal.dot(toCam).toFixed(2)}）`);
for (const [w, h] of [[1080, 512]]) {
	const aspect = w / h;
	const cam = new THREE.PerspectiveCamera(fovForAspect(aspect), aspect, 0.1, 120);
	cam.position.set(...HOME_POS);
	cam.lookAt(new THREE.Vector3(...HOME_TARGET));
	cam.updateMatrixWorld(true);
	const pts = [];
	for (const dx of [-1.0, 1.0]) for (const dy of [-0.75, 0.75]) {
		pts.push(new THREE.Vector3(dx, 1.25 + dy, 0.04).applyMatrix4(boardM).project(cam));
	}
	const xs = pts.map((p) => (p.x * 0.5 + 0.5) * w);
	const pw = Math.max(...xs) - Math.min(...xs);
	console.log(`    参考：1080x512での板の幅 ${pw.toFixed(0)}px（大型化前は約50px）`);
	check(pw > 55, `板が大型化で画面上で広がっている（幅 ${pw.toFixed(0)}px > 55px）`);
}

// ---- (5) HTMLパネル側の文案 ----
console.log("== (5) HTMLパネル：計画書どおりの文案か ==");
check(panelsSrc.includes("おみせのごあんない"), "park-panels.ts にタイトル「おみせのごあんない」がある");
for (const s of SENTENCES) {
	check(panelsSrc.includes(s), `park-panels.ts に文案がある: ${s.slice(0, 12)}…`);
}

console.log(failures.length ? `\nRESULT: FAIL (${failures.length}件)` : "\nRESULT: PASS");
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
