// おみせの屋外立てかんばんが玄関ポーチの柱に隠れていないか、
// レイキャストで検証する。park3d.ts から寸法をパースする。
// チェック: 顔の見える方向（看板面の法線から60°以内）にある視点から、
// タイトル帯・副題帯のサンプル点へレイを飛ばし、ポーチの柱（円柱）に
// 看板より手前で当たらないこと。
// 使い方: node tmp/verify-sign-occlusion.mjs [--signX=-2.4] [--signZ=2.45]
import * as THREE from "three";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/scripts/park3d.ts", import.meta.url), "utf8");

function must(re, label) {
	const m = src.match(re);
	if (!m) throw new Error(`parse failed: ${label}`);
	return m;
}

// --- park3d.ts から定数をパース ---
const shopRe =
	/\{\s*id: "shop",[\s\S]*?position: \[([-.\d, ]+)\],\s*rotationY: ([-.\d]+),\s*signX: ([-.\d]+),\s*signRot: ([-.\d]+),/;
const shopM = must(shopRe, "shop hall def");
const hallPos = shopM[1].split(",").map(Number);
const hallRotY = Number(shopM[2]);
let signX = Number(shopM[3]);
const signRot = Number(shopM[4]);
let signZ = Number(
	must(/sign\.position\.set\(def\.signX, 0, def\.signZ \?\? ([\d.]+)\)/, "sign z default")[1],
);
// 館ごとの signZ 上書き（おみせだけ 3.05。柱より前に看板を出すため）
const shopSignZ = src.match(/id: "shop",[\s\S]*?signZ: ([-\d.]+),/);
if (shopSignZ) signZ = Number(shopSignZ[1]);
const [, boardW, boardH] = must(
	/new THREE\.BoxGeometry\(([\d.]+), ([\d.]+), 0\.1\)/,
	"board geometry",
).map(Number);
const boardY = Number(must(/board\.position\.y = ([\d.]+);/, "board y")[1]);

// CLIオーバーライド（修正案の数値検証用）
for (const arg of process.argv.slice(2)) {
	const m = arg.match(/^--(signX|signZ)=([-.\d]+)$/);
	if (m) {
		if (m[1] === "signX") signX = Number(m[2]);
		else signZ = Number(m[2]);
	}
}

// ポーチの柱（buildPorch）：x=±0.95, z=2.7、円柱 r=0.09〜0.11、高さ 2.8（wide）。
// 台座・柱頭を含め r=0.14、y=0.35〜3.4 の円柱で近似する。
const COLUMNS = [
	{ x: -0.95, z: 2.7, r: 0.14, yMin: 0.35, yMax: 3.4 },
	{ x: 0.95, z: 2.7, r: 0.14, yMin: 0.35, yMax: 3.4 },
];

// --- ワールド変換 ---
const hallM = new THREE.Matrix4().compose(
	new THREE.Vector3(...hallPos),
	new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hallRotY, 0)),
	new THREE.Vector3(1, 1, 1),
);
const signM = hallM
	.clone()
	.multiply(
		new THREE.Matrix4().compose(
			new THREE.Vector3(signX, 0, signZ),
			new THREE.Quaternion().setFromEuler(new THREE.Euler(0, signRot, 0)),
			new THREE.Vector3(1, 1, 1),
		),
	);
function toWorld(local) {
	return new THREE.Vector3(...local).applyMatrix4(signM);
}
function hallToWorld(x, z) {
	return new THREE.Vector3(x, 0, z).applyMatrix4(hallM);
}
// 看板面の法線（ワールド）
const faceNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(
	new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hallRotY + signRot, 0)),
);

// 看板テクスチャの文字帯（看板ローカル座標。makeSignTexture の描画から算出）。
// 板 2.8x1.575m、キャンバス 640x360、タイトル 145px・中央 y=150、副題 60px・中央 y=268。
// タイトル帯: x -0.96〜+0.95、y 1.06〜1.69。副題帯: x -1.19〜+1.18、y 0.72〜0.99。
const BANDS = {
	title: { x0: -0.96, x1: 0.95, y0: 1.06, y1: 1.69, nx: 9, ny: 4 },
	subtitle: { x0: -1.19, x1: 1.18, y0: 0.72, y1: 0.99, nx: 13, ny: 3 },
};
function bandPoints(band) {
	const pts = [];
	for (let i = 0; i < band.nx; i++) {
		for (let j = 0; j < band.ny; j++) {
			const x = band.x0 + ((band.x1 - band.x0) * i) / (band.nx - 1);
			const y = band.y0 + ((band.y1 - band.y0) * j) / (band.ny - 1);
			pts.push(toWorld([x, y, 0.05])); // 板の前面
		}
	}
	return pts;
}

// --- レイと円柱の交差（y範囲付き） ---
function rayHitsColumn(origin, dir, maxDist, col) {
	// 柱の中心をワールド座標へ
	const c = hallToWorld(col.x, col.z);
	const ox = origin.x - c.x;
	const oz = origin.z - c.z;
	const dx = dir.x;
	const dz = dir.z;
	const a = dx * dx + dz * dz;
	if (a < 1e-9) return false;
	const b = 2 * (ox * dx + oz * dz);
	const cc = ox * ox + oz * oz - col.r * col.r;
	const disc = b * b - 4 * a * cc;
	if (disc < 0) return false;
	const t = (-b - Math.sqrt(disc)) / (2 * a);
	if (t <= 0.01 || t >= maxDist) return false;
	const y = origin.y + dir.y * t;
	return y >= col.yMin && y <= col.yMax;
}

// --- 視点 ---
const signCenter = toWorld([0, boardY, 0.05]);
const viewpoints = [];
// 顔の法線方向へ 2m / 4m / 6m の近接点
for (const d of [2, 4, 6]) {
	const p = signCenter
		.clone()
		.add(faceNormal.clone().multiplyScalar(d))
		.setY(1.7);
	viewpoints.push({ name: `正面${d}m`, pos: p });
}
// 広場・参道からの接近点（ライブ確認と同じ方角）
for (const [name, x, z] of [
	["広場中心", 0, 10],
	["南西", -6, 6],
	["南", 3, 12],
	["東", 12, 2],
	["参道", 2, 6],
]) {
	viewpoints.push({ name, pos: new THREE.Vector3(x, 1.7, z) });
}
// 看板中心を囲むリング（半径 5m / 9m、8方角）
for (const r of [5, 9]) {
	for (let k = 0; k < 8; k++) {
		const a = (k / 8) * Math.PI * 2;
		const p = new THREE.Vector3(
			signCenter.x + Math.sin(a) * r,
			1.7,
			signCenter.z + Math.cos(a) * r,
		);
		viewpoints.push({ name: `リングr${r}・${k * 45}°`, pos: p });
	}
}

let failures = 0;
console.log(`shop sign: signX=${signX} signZ=${signZ} board=${boardW}x${boardH} @y=${boardY}`);
console.log(`sign center world=(${signCenter.x.toFixed(2)}, ${signCenter.y.toFixed(2)}, ${signCenter.z.toFixed(2)}) faceNormal=(${faceNormal.x.toFixed(2)}, ${faceNormal.z.toFixed(2)})`);
for (const vp of viewpoints) {
	const toSign = signCenter.clone().sub(vp.pos);
	const dist = toSign.length();
	// 看板面の正面60°以内にある視点だけ判定（裏側・真横からは読めないのが当然）。
	// facing はカメラ位置から看板中心への方向と面法線の内積（+1 が正面）。
	const facing = vp.pos.clone().sub(signCenter).normalize().dot(faceNormal);
	if (facing < 0.5) {
		console.log(`  [skip] ${vp.name}: facing=${facing.toFixed(2)} (裏側・真横)`);
		continue;
	}
	const results = {};
	for (const [bandName, band] of Object.entries(BANDS)) {
		const pts = bandPoints(band);
		let hit = 0;
		for (const pt of pts) {
			const dir = pt.clone().sub(vp.pos);
			const maxDist = dir.length();
			dir.normalize();
			if (COLUMNS.some((c) => rayHitsColumn(vp.pos, dir, maxDist, c))) hit++;
		}
		results[bandName] = { hit, total: pts.length };
	}
	const bad = Object.entries(results).filter(([, r]) => r.hit > 0);
	const line =
		`  ${vp.name} (dist=${dist.toFixed(1)}m facing=${facing.toFixed(2)}): ` +
		Object.entries(results)
			.map(([n, r]) => `${n} ${r.hit}/${r.total} 隠れ`)
			.join(", ");
	console.log(line);
	if (bad.length > 0) failures++;
}
console.log(failures === 0 ? "PASS: 全ての正面視点でタイトル・副題が柱に隠れていない" : `FAIL: ${failures}視点で文字が柱に隠れている`);
process.exit(failures === 0 ? 0 : 1);
