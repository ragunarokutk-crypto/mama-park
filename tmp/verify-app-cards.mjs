// アプリ館のゲームカードが入館直後の1画面に4枚とも収まるかを検証する。
// park3d.ts を読んで配置をパースし、three.js で実際の射影計算を行う。
// チェック:
//   (1) 入館スポーン位置から見て、4枚のゲームカードの4隅すべてが画角内に
//       収まるか（aspect 1.78 / 1.33 / 0.6、|NDC| <= 0.95 の余裕つき）
//   (2) カードが部屋の内側・床の上・天井の下にあるか
//   (3) 机の脇を通れる幅（クランプ − 障害物の膨らみ）が十分か
//   (4) 回帰：読み物館の下段・上段カードがスポーン視界に入るか
//   (5) 回帰：奥の院の連絡先カードがスポーン視界に入るか
//   (6) スポーン位置が部屋クランプ内・家具の膨らみ矩形の外・正面の壁から離れているか
// 実行: node tmp/verify-app-cards.mjs （exit 1 = 失敗）
import * as THREE from "three";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/scripts/park3d.ts", import.meta.url), "utf8");

function must(re, label) {
	const m = src.match(re);
	if (!m) throw new Error(`parse failed: ${label}`);
	return m;
}
function num(s) {
	return Number(s);
}

// --- 定数 ---
const EYE_Y = num(must(/const EYE_Y = ([\d.]+);/, "EYE_Y")[1]);
const WALL_W = num(must(/const WALL_W = ([\d.]+);/, "WALL_W")[1]);
const WALL_D = num(must(/const WALL_D = ([\d.]+);/, "WALL_D")[1]);
const WALL_H = num(must(/const WALL_H = ([\d.]+);/, "WALL_H")[1]);
const PLINTH_H = num(must(/const PLINTH_H = ([\d.]+);/, "PLINTH_H")[1]);
const WALL_TOP = PLINTH_H + WALL_H;
const FLOOR_TOP = PLINTH_H + 0.08; // 床板の上面（0.08厚、中心 PLINTH_H+0.04）
const CEIL_BOTTOM = WALL_TOP - 0.29 - 0.04; // 天井板の下面
// 入館直後に立つ位置（館ローカルz）。INSIDE_OFFSET がなければ旧値 -0.3。
const INSIDE_OFFSET = (() => {
	const m = src.match(/const INSIDE_OFFSET = ([-\d.]+);/);
	return m ? num(m[1]) : -0.3;
})();

function hallDef(id) {
	// 正規表現リテラルで HALLS 配列を走査し、id ごとに position / rotationY を集める
	const re = /\{\s*id: "(\w+)",[\s\S]*?position: \[([-\d., ]+)\],\s*rotationY: ([-\d.]+),/g;
	for (const m of src.matchAll(re)) {
		if (m[1] === id) {
			return { position: m[2].split(",").map(Number), rotationY: num(m[3]) };
		}
	}
	throw new Error(`parse failed: ${id} hall def`);
}
const appHall = hallDef("app");
const notesHall = hallDef("notes");
const contactHall = hallDef("contact");

// --- アプリ館のカード配置（def.id === "app" ブロック内） ---
const appBlock = must(
	/\} else if \(def\.id === "app"\) \{([\s\S]*?)\n\t\} else if \(def\.id === "shop"\) \{/,
	"app branch",
)[1];
const appXs = appBlock
	.match(/const xs = \[([^\]]+)\];/)[1]
	.split(",")
	.map(Number);
const [, appCardY, appCardZ] = appBlock
	.match(/card\.position\.set\(xs\[i\], ([\d.]+), ([-\d.]+)\);/)
	.map(Number);

// --- 読み物館のカード配置（回帰用） ---
const notesBlock = must(
	/if \(def\.id === "notes"\) \{([\s\S]*?)\n\t\} else if \(def\.id === "app"\)/,
	"notes branch",
)[1];
const notesTopXs = must(/const topXs = \[([^\]]+)\];/, "notes top xs")[1]
	.split(",")
	.map(Number);
const notesBottomXs = must(/const bottomXs = \[([^\]]+)\];/, "notes bottom xs")[1]
	.split(",")
	.map(Number);
const notesTopShelfY = num(must(/\{ xs: topXs, shelfY: ([\d.]+) \}/, "notes top shelfY")[1]);
const notesBottomShelfY = num(must(/\{ xs: bottomXs, shelfY: ([\d.]+) \}/, "notes bottom shelfY")[1]);
const notesCardZ = num(must(/card\.position\.set\(x, row\.shelfY \+ 0\.03, ([-\d.]+)\)/, "notes card z")[1]);

// --- 奥の院のカード配置（回帰用：奥の院コメントでアンカーする） ---
const contactBlock = must(
	/\/\/ 奥の院：奥のカウンターに2つの連絡先カード([\s\S]*?)\n\t\}\n\n\treturn \{ group: g, cards \};/,
	"contact branch",
)[1];
const contactXs = contactBlock
	.match(/const xs = \[([^\]]+)\];/)[1]
	.split(",")
	.map(Number);
const [, contactCardY, contactCardZ] = contactBlock
	.match(/card\.position\.set\(xs\[i\], ([\d.]+), ([-\d.]+)\);/)
	.map(Number);
// ダイエットカード（奥の院の背面棚下段。2026-12-01 追加）
const dietMatch = contactBlock.match(/dietCard\.position\.set\(([\d.-]+), ([\d.]+), ([-\d.]+)\);/);
if (!dietMatch) throw new Error("parse failed: diet card position");
const [dietX, dietY, dietZ] = dietMatch.slice(1).map(Number);

// --- クランプと障害物 ---
const [, clampX0, clampX1] = must(
	/local\.x = THREE\.MathUtils\.clamp\(local\.x, ([-\d.]+), ([\d.]+)\);/,
	"room clamp x",
).map(Number);
const [, clampZ0, clampZ1] = must(
	/local\.z = THREE\.MathUtils\.clamp\(local\.z, ([-\d.]+), ([\d.]+)\);/,
	"room clamp z",
).map(Number);
function obstacle(id) {
	const re = /(\w+): \[\{ x0: ([-\d.]+), x1: ([-\d.]+), z0: ([-\d.]+), z1: ([-\d.]+) \}\]/g;
	for (const m of src.matchAll(re)) {
		if (m[1] === id) {
			return { x0: num(m[2]), x1: num(m[3]), z0: num(m[4]), z1: num(m[5]) };
		}
	}
	throw new Error(`parse failed: ${id} obstacle`);
}
const OB_RADIUS = 0.25;
const obstacles = { app: obstacle("app"), notes: obstacle("notes"), contact: obstacle("contact"), shop: obstacle("shop") };

console.log(
	`parsed: EYE_Y=${EYE_Y} WALL ${WALL_W}x${WALL_D} floorTop=${FLOOR_TOP} ceilBottom=${CEIL_BOTTOM.toFixed(2)} INSIDE_OFFSET=${INSIDE_OFFSET}`,
);
console.log(
	`  app hall pos=[${appHall.position}] rotY=${appHall.rotationY}; cards xs=[${appXs}] y=${appCardY} z=${appCardZ}`,
);
console.log(
	`  notes top xs=[${notesTopXs}] shelfY=${notesTopShelfY} / bottom xs=[${notesBottomXs}] shelfY=${notesBottomShelfY} z=${notesCardZ}`,
);
console.log(`  contact cards xs=[${contactXs}] y=${contactCardY} z=${contactCardZ}`);
console.log(`  diet card x=${dietX} y=${dietY} z=${dietZ}`);
console.log(
	`  clamp x=[${clampX0},${clampX1}] z=[${clampZ0},${clampZ1}] obstacles=${JSON.stringify(obstacles)} (radius ${OB_RADIUS})`,
);

function fovForAspect(aspect) {
	if (aspect >= 1.6) return 55;
	if (aspect >= 1.2) return 58;
	if (aspect >= 0.9) return 64;
	if (aspect >= 0.7) return 70;
	return 76;
}

// 館ローカル座標→ワールド変換
function hallMatrix(hall) {
	return new THREE.Matrix4().compose(
		new THREE.Vector3(...hall.position),
		new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hall.rotationY, 0)),
		new THREE.Vector3(1, 1, 1),
	);
}

// スポーン位置のカメラ（入館直後。yaw=rotationY で奥の壁を向く）
function spawnCamera(hall, aspect, yawOffset = 0) {
	const m = hallMatrix(hall);
	const pos = new THREE.Vector3(0, EYE_Y, INSIDE_OFFSET).applyMatrix4(m);
	const camera = new THREE.PerspectiveCamera(fovForAspect(aspect), aspect, 0.1, 160);
	camera.position.copy(pos);
	camera.rotation.order = "YXZ";
	camera.rotation.set(0, hall.rotationY + yawOffset, 0);
	camera.updateMatrixWorld(true);
	return camera;
}

// カード（0.5×0.68 の板、グループ原点が下端、板の中心は +0.34、
// グループは rotation.x=-0.06 でわずかに後傾）の4隅＋中心をNDCに投影。
// 隅は板の前面（+z面、厚さ0.04の前面）で取る。
const CARD_TILT = -0.06;
function cardCorners(hall, x, groupY, z) {
	const m = hallMatrix(hall);
	const pts = [];
	const cos = Math.cos(CARD_TILT);
	const sin = Math.sin(CARD_TILT);
	for (const dx of [-0.25, 0.25]) {
		for (const dy of [0, 0.68]) {
			// グループローカル (dx, dy, 0.02) を X 軸回転してから平行移動
			const ly = dy * cos - 0.02 * sin;
			const lz = dy * sin + 0.02 * cos;
			pts.push(new THREE.Vector3(x + dx, groupY + ly, z + lz).applyMatrix4(m));
		}
	}
	const cy = groupY + 0.34 * cos - 0.02 * sin;
	const cz = z + 0.34 * sin + 0.02 * cos;
	const center = new THREE.Vector3(x, cy, cz).applyMatrix4(m);
	return { corners: pts, center };
}

function ndcOf(p, camera) {
	const v = p.clone().project(camera);
	return { x: v.x, y: v.y, z: v.z, inside: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z >= -1 && v.z <= 1 };
}
const MARGIN = 0.95; // 画角の端から5%の余裕
function insideMargin(ndc) {
	return Math.abs(ndc.x) <= MARGIN && Math.abs(ndc.y) <= MARGIN && ndc.z >= -1 && ndc.z <= 1;
}

let failures = [];
function check(cond, msg) {
	console.log(`  ${cond ? "OK  " : "FAIL"} ${msg}`);
	if (!cond) failures.push(msg);
}

const CARD_HALF_W = 0.25;
const ROOM_INNER_X = WALL_W / 2 - 0.3; // 壁の内面からカード半幅を引いた目安
const ROOM_INNER_Z = WALL_D / 2 - 0.3;
const FRONT_INNER_Z = WALL_D / 2 - 0.3; // 正面の壁の内面（ローカルz）

console.log("\n== (1) アプリ館カード：スポーン視界に4枚すべて収まるか（4隅・余裕つき） ==");
for (const aspect of [1.78, 1.33, 0.6]) {
	const camera = spawnCamera(appHall, aspect);
	let maxAbsX = 0;
	let maxAbsY = 0;
	let allInside = true;
	for (const x of appXs) {
		const { corners, center } = cardCorners(appHall, x, appCardY, appCardZ);
		for (const p of corners) {
			const n = ndcOf(p, camera);
			maxAbsX = Math.max(maxAbsX, Math.abs(n.x));
			maxAbsY = Math.max(maxAbsY, Math.abs(n.y));
			if (!insideMargin(n)) allInside = false;
		}
		const c = ndcOf(center, camera);
		maxAbsX = Math.max(maxAbsX, Math.abs(c.x));
		maxAbsY = Math.max(maxAbsY, Math.abs(c.y));
	}
	console.log(
		`  aspect ${aspect}: 4隅の最大 |NDC x|=${maxAbsX.toFixed(3)} |NDC y|=${maxAbsY.toFixed(3)} （<= ${MARGIN} が合格）`,
	);
	check(allInside, `aspect ${aspect} で4枚のカードの4隅すべてが画角内（余裕 ${MARGIN}）`);
}

console.log("\n== (1b) 参考：スポーン位置から180°振り向いた場合（ドア側） ==");
{
	const camera = spawnCamera(appHall, 1.78, Math.PI);
	for (const x of appXs) {
		const { center } = cardCorners(appHall, x, appCardY, appCardZ);
		const c = ndcOf(center, camera);
		console.log(`  x=${x}: 中心 NDC(${c.x.toFixed(2)}, ${c.y.toFixed(2)}) 画角内=${c.inside}`);
	}
}

console.log("\n== (2) アプリ館カード：部屋の範囲・床・天井 ==");
for (const x of appXs) {
	const cy = appCardY + 0.34;
	const top = appCardY + 0.68;
	const ok =
		Math.abs(x) + CARD_HALF_W <= ROOM_INNER_X + 0.25 &&
		Math.abs(appCardZ) <= ROOM_INNER_Z &&
		appCardY >= FLOOR_TOP - 0.01 &&
		top <= CEIL_BOTTOM;
	console.log(
		`  x=${x}: 下端y=${appCardY} 上端y=${top.toFixed(2)} z=${appCardZ} → ${ok ? "範囲内" : "範囲外"}`,
	);
	check(ok, `カード x=${x} が部屋の範囲内・床の上・天井の下`);
}

console.log("\n== (3) 机の脇を通れる幅 ==");
{
	const corridor = clampX1 - (obstacles.app.x1 + OB_RADIUS);
	console.log(
		`  クランプ右端 x=${clampX1} / 障害物（机）右端+半径 x=${obstacles.app.x1 + OB_RADIUS} → 脇の通路幅 ${corridor.toFixed(2)}m`,
	);
	check(corridor >= 0.15, `脇の通路幅が 0.15m 以上（実際 ${corridor.toFixed(2)}m）`);
}

console.log("\n== (4) 読み物館のカード：12枚すべてがスポーン視界に収まるか（4隅・余裕つき） ==");
// 上段6枚＋下段6枚。デスクトップ幅（1.78 / 1.33）では全12枚の4隅が画角内であること。
// モバイル幅（0.6）は6枚並びでは物理的に収まらない（カード幅0.5m×6枚が画角より
// 広い）ため、結果を報告するだけにし、失敗にはしない（ドラッグで見まわせる）。
for (const aspect of [1.78, 1.33]) {
	const camera = spawnCamera(notesHall, aspect);
	let allInside = true;
	let maxAbsX = 0;
	let maxAbsY = 0;
	let insideCount = 0;
	for (const [rowName, xs, shelfY] of [
		["上段", notesTopXs, notesTopShelfY],
		["下段", notesBottomXs, notesBottomShelfY],
	]) {
		for (const x of xs) {
			const { corners, center } = cardCorners(notesHall, x, shelfY + 0.03, notesCardZ);
			let cardInside = true;
			for (const pt of [...corners, center]) {
				const n = ndcOf(pt, camera);
				maxAbsX = Math.max(maxAbsX, Math.abs(n.x));
				maxAbsY = Math.max(maxAbsY, Math.abs(n.y));
				if (!insideMargin(n)) {
					cardInside = false;
					allInside = false;
				}
			}
			if (cardInside) insideCount++;
		}
	}
	console.log(
		`  aspect ${aspect}: 12枚中 ${insideCount}/12 枚が4隅とも画角内 / 4隅の最大 |NDC x|=${maxAbsX.toFixed(3)} |NDC y|=${maxAbsY.toFixed(3)} （<= ${MARGIN} が合格）`,
	);
	check(allInside, `aspect ${aspect} で読み物館の12枚のカードの4隅すべてが画角内（余裕 ${MARGIN}）`);
}
{
	const camera = spawnCamera(notesHall, 0.6);
	let insideCount = 0;
	for (const [xs, shelfY] of [
		[notesTopXs, notesTopShelfY],
		[notesBottomXs, notesBottomShelfY],
	]) {
		for (const x of xs) {
			const { center } = cardCorners(notesHall, x, shelfY + 0.03, notesCardZ);
			if (ndcOf(center, camera).inside) insideCount++;
		}
	}
	console.log(
		`  aspect 0.6（参考・失敗にしない）: 中心が画角内 ${insideCount}/12 枚。6枚並びは縦長画面では端が切れるため、ドラッグで見まわす設計。`,
	);
}

console.log("\n== (5) 回帰：奥の院の連絡先カード（スポーン視界） ==");
{
	const camera = spawnCamera(contactHall, 1.78);
	const results = contactXs.map((x) => {
		const { center } = cardCorners(contactHall, x, contactCardY, contactCardZ);
		return { x, inside: ndcOf(center, camera).inside };
	});
	const inside = results.filter((r) => r.inside).length;
	console.log(
		`  aspect 1.78: 中心が画角内 ${inside}/2 (${results.map((r) => `${r.x}:${r.inside ? "○" : "×"}`).join(" ")})`,
	);
	check(inside === 2, `奥の院の連絡先カード2枚の中心がスポーン視界内（実際 ${inside}/2）`);
}

console.log("\n== (5b) ダイエットカード：スポーン視界に収まるか（4隅・余裕つき） ==");
for (const aspect of [1.78, 1.33, 0.6]) {
	const camera = spawnCamera(contactHall, aspect);
	const { corners, center } = cardCorners(contactHall, dietX, dietY, dietZ);
	let maxAbsX = 0;
	let maxAbsY = 0;
	let allInside = true;
	for (const p of [...corners, center]) {
		const n = ndcOf(p, camera);
		maxAbsX = Math.max(maxAbsX, Math.abs(n.x));
		maxAbsY = Math.max(maxAbsY, Math.abs(n.y));
		if (!insideMargin(n)) allInside = false;
	}
	console.log(
		`  aspect ${aspect}: 4隅の最大 |NDC x|=${maxAbsX.toFixed(3)} |NDC y|=${maxAbsY.toFixed(3)} （<= ${MARGIN} が合格）`,
	);
	check(allInside, `aspect ${aspect} でダイエットカードの4隅すべてが画角内（余裕 ${MARGIN}）`);
}

console.log("\n== (6) スポーン位置の健全性 ==");
{
	const inClampZ = INSIDE_OFFSET >= clampZ0 && INSIDE_OFFSET <= clampZ1;
	console.log(`  INSIDE_OFFSET=${INSIDE_OFFSET} が部屋クランプ z=[${clampZ0},${clampZ1}] の範囲内: ${inClampZ}`);
	check(inClampZ, `スポーン位置 z=${INSIDE_OFFSET} が部屋クランプ内`);
	for (const [id, o] of Object.entries(obstacles)) {
		const clear = INSIDE_OFFSET < o.z0 - OB_RADIUS || INSIDE_OFFSET > o.z1 + OB_RADIUS;
		const dist = Math.min(
			Math.abs(INSIDE_OFFSET - (o.z0 - OB_RADIUS)),
			Math.abs(INSIDE_OFFSET - (o.z1 + OB_RADIUS)),
		);
		console.log(
			`  ${id}館の家具（膨らみ後 z=[${(o.z0 - OB_RADIUS).toFixed(2)},${(o.z1 + OB_RADIUS).toFixed(2)}]）からスポーンが外: ${clear}（最短 ${dist.toFixed(2)}m）`,
		);
		check(clear, `スポーン位置が${id}館の家具の膨らみ矩形の外`);
	}
	const wallClear = FRONT_INNER_Z - INSIDE_OFFSET;
	console.log(`  正面の壁の内面 z=${FRONT_INNER_Z} からスポーンまでの距離 ${wallClear.toFixed(2)}m`);
	// スポーンはドアを入ってすぐの位置が意図した設計（机の衝突判定の外に
	// 置けるのはドア際しかない）。壁から 0.15m 以上あれば、ニアプレーン
	// （0.1m）の内側に入らず、振り返ったときにドア越しに外が見える。
	check(wallClear >= 0.15, `スポーンが正面の壁から 0.15m 以上離れている（実際 ${wallClear.toFixed(2)}m）`);
}

console.log(failures.length ? `\nRESULT: FAIL (${failures.length}件)` : "\nRESULT: PASS");
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
