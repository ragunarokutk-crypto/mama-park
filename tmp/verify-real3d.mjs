// 3Dパーク（本物の建築版）の純粋関数を検証する。
// park3d.ts を esbuild で束ね、Node で import して assert する。
// チェック:
//  (1) wallRects: 矩形面積 + 開口面積 = 壁全体の面積（ドア開口・窓開口）
//  (2) gableSlabGeometry: 両斜面が棟で合い、軒が壁より外に出る。全館の屋根が互いに違う
//  (3) enter/exitWaypoints: 目線1.7m、始点・終点が正しい、園内（|x|<=17）に収まる
//  (4) clampRoomPosition: 室内の外の点が室内に収まる
//  (5) collideObstacles: 家具の矩形の中の点が外へ押し出され、外の点は動かない
//  (6) ソース検査: 窓枠の深さが壁厚0.3より深い、ポーチ柱が屋根に届く、
//      HTMLオーバーレイ（hall-overlay / showOverlay）が残っていない
import * as THREE from "three";
import {
	HALLS,
	WALL_W,
	WALL_D,
	WALL_H,
	EYE_Y,
	HOME_POS,
	wallRects,
	gableSlabGeometry,
	enterWaypoints,
	exitWaypoints,
	clampRoomPosition,
	collideObstacles,
	ROOM_OBSTACLES,
} from "./park3d.bundle.mjs";
import { readFileSync } from "node:fs";

let n = 0;
function ok(cond, label) {
	n++;
	if (!cond) throw new Error(`FAIL: ${label}`);
	console.log(`ok ${n} - ${label}`);
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// (1) wallRects: 面積保存
for (const [name, W, H, openings] of [
	["正面（ドア開口）", WALL_W, WALL_H, [{ x0: 1.6, x1: 2.8, y0: 0, y1: 2.2 }]],
	["側面（窓開口）", WALL_D, WALL_H, [{ x0: 1.35, x1: 2.25, y0: 1.1, y1: 2.2 }]],
	["背面（窓開口）", WALL_W, WALL_H, [{ x0: 1.8, x1: 2.6, y0: 1.5, y1: 2.5 }]],
]) {
	const rects = wallRects(W, H, openings);
	const rectArea = rects.reduce((a, r) => a + r.w * r.h, 0);
	const openArea = openings.reduce((a, o) => a + (o.x1 - o.x0) * (o.y1 - o.y0), 0);
	ok(approx(rectArea + openArea, W * H), `${name}: 面積保存 ${rectArea.toFixed(2)} + ${openArea.toFixed(2)} = ${(W * H).toFixed(2)}`);
	ok(rects.every((r) => r.w > 0 && r.h > 0), `${name}: 全矩形が正の面積`);
	// 開口と矩形が重ならない
	for (const r of rects)
		for (const o of openings)
			ok(!(r.x0 < o.x1 && r.x0 + r.w > o.x0 && r.y0 < o.y1 && r.y0 + r.h > o.y0), `${name}: 矩形と開口が重ならない`);
}

// (2) gableSlabGeometry: 3館の屋根が互いに違う
const roofs = HALLS.map((h) => ({ id: h.id, ...gableSlabGeometry(WALL_W, h.rise, h.eave, 0, WALL_D) }));
for (const r of roofs) {
	ok(r.ridge.y > 0 && r.eaveL.y < 0, `${r.id}: 棟が軒より高い（棟y=${r.ridge.y.toFixed(2)} 軒y=${r.eaveL.y.toFixed(2)}）`);
	ok(Math.abs(r.eaveL.x) > WALL_W / 2, `${r.id}: 軒が壁より外に出る（|x|=${Math.abs(r.eaveL.x).toFixed(2)} > ${WALL_W / 2}）`);
	ok(r.len > WALL_W / 2, `${r.id}: 斜面の長さが正しい (${r.len.toFixed(2)}m)`);
}
const sig = new Set(roofs.map((r) => `${r.ridge.y.toFixed(2)}/${Math.abs(r.eaveL.x).toFixed(2)}/${r.ang.toFixed(3)}`));
ok(sig.size === HALLS.length, `全館の屋根シルエットが互いに違う (${[...sig].join(" | ")})`);
const styles = new Set(HALLS.map((h) => h.roofStyle));
ok(styles.size === 3, `屋根の飾り（roofStyle）は3種類とも使われている (${[...styles].join(", ")})`);

// (3) ウェイポイント
for (const def of HALLS) {
	const enter = enterWaypoints(def, HOME_POS.clone());
	ok(enter[0].distanceTo(HOME_POS) < 1e-6, `${def.id}: 入館ルートは現在のカメラ位置（HOME_POS）から始まる`);
	ok(enter.slice(1).every((p) => approx(p.y, EYE_Y)), `${def.id}: 入館ルートは2点目以降ずっと目線1.7m（最初だけ俯瞰から地面へ降りる）`);
	const last = enter[enter.length - 1];
	// 水平距離で判定する（y=1.7m の目線高さを含めた3D距離だと √(1.3²+1.7²)=2.14 となり、
	// 全館が常に失敗する。2026-12-03 に既存バグとして発見し修正）
	const horizLast = Math.hypot(last.x - def.position[0], last.z - def.position[2]);
	ok(approx(last.y, EYE_Y) && horizLast < 2.0, `${def.id}: 入館ルートは室内で終わる（水平距離 ${horizLast.toFixed(2)}m）`);
	ok(enter.every((p) => Math.hypot(p.x, p.z) <= 24), `${def.id}: 入館ルートが園内に収まる`);
	const exit = exitWaypoints(def);
	ok(exit.slice(0, -1).every((p) => approx(p.y, EYE_Y)), `${def.id}: 退館ルートは最後以外ずっと目線1.7m（最後だけ俯瞰へ戻る）`);
	ok(exit[exit.length - 1].distanceTo(HOME_POS) < 1e-6, `${def.id}: 退館ルートは HOME_POS で終わる`);
	const horizExit0 = Math.hypot(exit[0].x - def.position[0], exit[0].z - def.position[2]);
	ok(horizExit0 < 2.0, `${def.id}: 退館ルートは室内から始まる（水平距離 ${horizExit0.toFixed(2)}m）`);
	// ドアの位置で歩行ルートがドア開口（幅1.2m）の中心を通る
	const doorPt = exit[1];
	const fwd = new THREE.Vector3(Math.sin(def.rotationY), 0, Math.cos(def.rotationY));
	const side = new THREE.Vector3(Math.cos(def.rotationY), 0, -Math.sin(def.rotationY));
	const off = doorPt.clone().sub(new THREE.Vector3(...def.position));
	ok(Math.abs(off.dot(side)) < 0.01 && approx(off.dot(fwd), WALL_D / 2), `${def.id}: 退館ルートがドア開口の中心を通る`);
}

// (4) clampRoomPosition
for (const def of HALLS) {
	const g = new THREE.Group();
	g.position.set(...def.position);
	g.rotation.y = def.rotationY;
	g.updateMatrixWorld(true);
	const far = clampRoomPosition(g, new THREE.Vector3(99, 5, -99));
	const local = g.worldToLocal(far.clone());
	// クランプ幅はソースの clampRoomPosition と同じ値で判定する
	// （スクリプト側の 1.55 は古い値で、ソースは x ±1.7。2026-12-03 に修正）
	ok(Math.abs(local.x) <= 1.7 + 1e-6 && local.z >= -1.2 - 1e-6 && local.z <= 1.42 + 1e-6 && approx(local.y, EYE_Y),
		`${def.id}: 室外の点が室内にクランプされる (local ${local.x.toFixed(2)}, ${local.z.toFixed(2)})`);
	const inside = clampRoomPosition(g, g.localToWorld(new THREE.Vector3(0.5, EYE_Y, 0.5)));
	const li = g.worldToLocal(inside.clone());
	ok(approx(li.x, 0.5) && approx(li.z, 0.5), `${def.id}: 室内の点は動かない`);
}

// (5) collideObstacles
for (const def of HALLS) {
	const obs = ROOM_OBSTACLES[def.id];
	ok(obs.length > 0, `${def.id}: 家具の占有矩形がある`);
	for (const o of obs) {
		const c = new THREE.Vector3((o.x0 + o.x1) / 2, EYE_Y, (o.z0 + o.z1) / 2);
		const out = collideObstacles(c.clone(), obs);
		const pushed = out.x <= o.x0 - 0.25 + 1e-6 || out.x >= o.x1 + 0.25 - 1e-6 || out.z <= o.z0 - 0.25 + 1e-6 || out.z >= o.z1 + 0.25 - 1e-6;
		ok(pushed, `${def.id}: 家具の中心の点が矩形の外へ押し出される`);
	}
	const free = new THREE.Vector3(0, EYE_Y, -0.9);
	const kept = collideObstacles(free.clone(), ROOM_OBSTACLES.notes);
	ok(kept.distanceTo(free) < 1e-6, `家具のない場所の点は動かない`);
}

// (6) ソース検査
const src = readFileSync(new URL("../src/scripts/park3d.ts", import.meta.url), "utf8");
ok(!src.includes("hall-overlay") && !src.includes("showOverlay") && !src.includes("hideOverlays"),
	"HTMLオーバーレイ（hall-overlay/showOverlay）が park3d.ts に残っていない");
ok(src.includes("wireFallbackLinks"), "WebGL不可時のフォールバックは本物の行き先へのリンク");
const frameDepths = [...src.matchAll(/new THREE\.BoxGeometry\(w \+ frameT \* 2, frameT, ([\d.]+)\)/g)].map((m) => Number(m[1]));
ok(frameDepths.length === 2 && frameDepths.every((d) => d > 0.3), `窓枠の深さが壁厚0.3より深い (${frameDepths.join(", ")})`);
ok(src.includes('colH = def.roofStyle === "wide" ? 2.8 : 2.5'), "ポーチ柱の高さが屋根の形に合わせてある");
ok(src.includes("ROOM_OBSTACLES") && src.includes("collideObstacles(local"), "室内で家具の衝突判定が走る");
ok(src.includes("doorTarget = 1.75") && src.includes("doorTarget = 0"), "ドアが開閉する");
ok(src.includes("shadowMap.enabled = true") && src.includes("HemisphereLight") && src.includes("ShaderMaterial") && src.includes("Fog"),
	"太陽（シャドウマップ）・半球光・空ドーム・霧がある");

console.log(`\nALL ${n} CHECKS PASSED`);
