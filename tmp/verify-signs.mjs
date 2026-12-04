// 3Dパークの立てかんばんを、初期カメラ視点で画面に投影して検証する。
// park3d.ts を読んで館・かんばんの寸法をパースし、3Dの計算だけ three.js で行う。
// チェック: (1) 4つのかんばん同士が画面上で重ならない (2) 全て画角に収まる
//           (3) 館名の文字の画面上の高さ（CSS px換算）
import * as THREE from "three";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/scripts/park3d.ts", import.meta.url), "utf8");

function must(re, label) {
	const m = src.match(re);
	if (!m) throw new Error(`parse failed: ${label}`);
	return m;
}

// --- park3d.ts から定数をパース ---
const halls = [];
const hallRe =
	/\{\s*id: "(\w+)",[\s\S]*?position: \[([-\d., ]+)\],\s*rotationY: ([-\d.]+),\s*signX: ([-\d.]+),\s*signRot: ([-\d.]+),/g;
for (const m of src.matchAll(hallRe)) {
	halls.push({
		id: m[1],
		position: m[2].split(",").map(Number),
		rotationY: Number(m[3]),
		signX: Number(m[4]),
		signRot: Number(m[5]),
	});
}
if (halls.length !== 4) throw new Error(`expected 4 halls, got ${halls.length}`);

// 看板の奥行位置：既定値＋館ごとの上書き（おみせだけ signZ 3.05。柱より前に出すため）
const defaultSignZ = Number(
	must(/sign\.position\.set\(def\.signX, 0, def\.signZ \?\? ([\d.]+)\)/, "sign z default")[1],
);
const shopSignZ = src.match(/id: "shop",[\s\S]*?signZ: ([-\d.]+),/);
for (const h of halls) if (h.id === "shop" && shopSignZ) h.signZ = Number(shopSignZ[1]);
const signZ = (h) => h.signZ ?? defaultSignZ;
const [, boardW, boardH] = must(
	/new THREE\.BoxGeometry\(([\d.]+), ([\d.]+), 0\.1\)/,
	"board geometry",
).map(Number);
const boardY = Number(must(/board\.position\.y = ([\d.]+);/, "board y")[1]);
const [, canvasW, canvasH] = must(
	/canvas\.width = (\d+);\s*canvas\.height = (\d+);/,
	"canvas size",
).map(Number);
const nameFont = Number(must(/"700 (\d+)px 'Zen Maru Gothic'/, "name font")[1]);
const subFontMatch = src.match(/"700 (\d+)px 'JetBrains Mono'/);
const subFont = subFontMatch ? Number(subFontMatch[1]) : null;
const homePos = must(/const HOME_POS = new THREE\.Vector3\(([^)]+)\);/, "HOME_POS")[1]
	.split(",")
	.map(Number);
const homeTarget = must(/const HOME_TARGET = new THREE\.Vector3\(([^)]+)\);/, "HOME_TARGET")[1]
	.split(",")
	.map(Number);

console.log(
	`parsed: board ${boardW}x${boardH} @y=${boardY}, canvas ${canvasW}x${canvasH}, ` +
		`nameFont=${nameFont}px, subFont=${subFont ?? "なし"}, signZ=${halls.map((h) => `${h.id}:${signZ(h)}`).join(" ")}`,
);
for (const h of halls) {
	console.log(
		`  ${h.id}: pos=[${h.position}] rotY=${h.rotationY} signX=${h.signX} signRot=${h.signRot}`,
	);
}

// --- park3d.ts と同じ視野関数 ---
function fovForAspect(aspect) {
	if (aspect >= 1.6) return 55;
	if (aspect >= 1.2) return 58;
	if (aspect >= 0.9) return 64;
	if (aspect >= 0.7) return 70;
	return 76;
}

// --- かんばん8頂点をNDCに投影 ---
function signAABB(hall, camera) {
	const hallM = new THREE.Matrix4().compose(
		new THREE.Vector3(...hall.position),
		new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hall.rotationY, 0)),
		new THREE.Vector3(1, 1, 1),
	);
	const signM = hallM
		.clone()
		.multiply(
			new THREE.Matrix4().compose(
				new THREE.Vector3(hall.signX, 0, signZ(hall)),
				new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hall.signRot, 0)),
				new THREE.Vector3(1, 1, 1),
			),
		);
	let minX = Infinity,
		minY = Infinity,
		maxX = -Infinity,
		maxY = -Infinity;
	for (const sx of [-boardW / 2, boardW / 2]) {
		for (const sy of [boardY - boardH / 2, boardY + boardH / 2]) {
			for (const sz of [-0.05, 0.05]) {
				const v = new THREE.Vector3(sx, sy, sz).applyMatrix4(signM).project(camera);
				minX = Math.min(minX, v.x);
				maxX = Math.max(maxX, v.x);
				minY = Math.min(minY, v.y);
				maxY = Math.max(maxY, v.y);
			}
		}
	}
	return { minX, minY, maxX, maxY };
}

const aspects = [2.19, 1.83, 1.33, 1.0, 0.7, 0.59];
const mounts = [
	[1136, 518], // 1280x720 デスクトップ
	[1136, 620], // 1440x900 デスクトップ
	[800, 600],
	[358, 608], // スマホ縦
];
let allOk = true;

for (const aspect of aspects) {
	const camera = new THREE.PerspectiveCamera(fovForAspect(aspect), aspect, 0.1, 120);
	camera.position.set(...homePos);
	camera.lookAt(new THREE.Vector3(...homeTarget));
	camera.updateMatrixWorld(true);

	const boxes = {};
	for (const h of halls) boxes[h.id] = signAABB(h, camera);

	// 重なりチェック（0.01 NDC の余白を要求）。全ペアを総当たりする。
	const pairs = [];
	for (let i = 0; i < halls.length; i++) {
		for (let j = i + 1; j < halls.length; j++) {
			pairs.push([halls[i].id, halls[j].id]);
		}
	}
	let overlapMsg = "重なりなし";
	for (const [a, b] of pairs) {
		const A = boxes[a],
			B = boxes[b];
		const m = 0.01;
		const overlap =
			A.minX - m < B.maxX && B.minX - m < A.maxX && A.minY - m < B.maxY && B.minY - m < A.maxY;
		if (overlap) {
			overlapMsg = `重なりあり: ${a} × ${b}`;
			allOk = false;
		}
	}
	// 画角チェック
	const out = Object.entries(boxes)
		.filter(
			([, b]) => b.minX < -1 || b.maxX > 1 || b.minY < -1 || b.maxY > 1,
		)
		.map(([id]) => id);
	if (out.length) {
		overlapMsg += ` / 画角外: ${out.join(",")}`;
		allOk = false;
	}
	console.log(
		`aspect ${aspect} (fov ${fovForAspect(aspect)}): ${overlapMsg} | ` +
			Object.entries(boxes)
				.map(
					([id, b]) =>
						`${id} x[${b.minX.toFixed(2)},${b.maxX.toFixed(2)}] y[${b.minY.toFixed(2)},${b.maxY.toFixed(2)}]`,
				)
				.join(" "),
	);
}

// --- 文字サイズの見積もり（初期視点・aspect 1.83 のかんばん高さから） ---
console.log("\n館名の文字高さ（CSS px換算・初期視点）:");
for (const [mw, mh] of mounts) {
	const aspect = mw / mh;
	const camera = new THREE.PerspectiveCamera(fovForAspect(aspect), aspect, 0.1, 120);
	camera.position.set(...homePos);
	camera.lookAt(new THREE.Vector3(...homeTarget));
	camera.updateMatrixWorld(true);
	const heights = halls.map((h) => {
		const b = signAABB(h, camera);
		const boardPx = ((b.maxY - b.minY) / 2) * mh;
		return {
			id: h.id,
			boardPx: boardPx.toFixed(1),
			namePx: ((nameFont / canvasH) * boardPx).toFixed(1),
			subPx: subFont ? ((subFont / canvasH) * boardPx).toFixed(1) : "なし",
		};
	});
	console.log(
		`  mount ${mw}x${mh}: ` +
			heights.map((x) => `${x.id} 板${x.boardPx}px 館名${x.namePx}px 副題${x.subPx}px`).join(" | "),
	);
}

console.log(allOk ? "\nRESULT: PASS（重なりなし・全て画角内）" : "\nRESULT: FAIL");
process.exit(allOk ? 0 : 1);
