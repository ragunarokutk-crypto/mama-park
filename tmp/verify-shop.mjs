// おみせ（shop 館）の検証。park3d.ts・booth-products.json・各ファイルを読み、
// three.js で実際の射影計算を行う。
// チェック:
//   (1) booth-products.json：28本の商品データ（価格・URL・カバー画像）が揃っているか
//   (2) park3d.ts：shop 館の定義（位置・向き・副題つき看板）と、屋根が他館と違うか
//   (3) おみせのカード：32枠（4段×8列・0.62倍）がスポーン視界に収まるか・部屋の範囲内か
//   (4) スポーン位置が部屋クランプ内・カウンターの膨らみ矩形の外か
//   (5) 入口の案内板が、初期視点で他館の立てかんばんと重ならず画角内に収まるか
//   (6) ソース検査：index.astro の入館ボタン・park-data、Base.astro のナビ、
//       seed.json のメニュー、/shop リダイレクト、パネルの商品開示
// 実行: node tmp/verify-shop.mjs （exit 1 = 失敗）
import * as THREE from "three";
import { readFileSync, existsSync } from "node:fs";

const root = new URL("..", import.meta.url);
const src = readFileSync(new URL("../src/scripts/park3d.ts", import.meta.url), "utf8");
const panelsSrc = readFileSync(new URL("../src/scripts/park-panels.ts", import.meta.url), "utf8");
const indexSrc = readFileSync(new URL("../src/pages/index.astro", import.meta.url), "utf8");
const baseSrc = readFileSync(new URL("../src/layouts/Base.astro", import.meta.url), "utf8");
const seed = JSON.parse(readFileSync(new URL("../seed/seed.json", import.meta.url), "utf8"));
const products = JSON.parse(readFileSync(new URL("../src/data/booth-products.json", import.meta.url), "utf8"));
const shopRedirect = readFileSync(new URL("../src/pages/shop/index.astro", import.meta.url), "utf8");

let failures = [];
function check(cond, msg) {
	console.log(`  ${cond ? "OK  " : "FAIL"} ${msg}`);
	if (!cond) failures.push(msg);
}
function must(re, label) {
	const m = src.match(re);
	if (!m) throw new Error(`parse failed: ${label}`);
	return m;
}
function num(s) {
	return Number(s);
}

const EYE_Y = num(must(/const EYE_Y = ([\d.]+);/, "EYE_Y")[1]);
const WALL_W = num(must(/const WALL_W = ([\d.]+);/, "WALL_W")[1]);
const WALL_D = num(must(/const WALL_D = ([\d.]+);/, "WALL_D")[1]);
const WALL_H = num(must(/const WALL_H = ([\d.]+);/, "WALL_H")[1]);
const PLINTH_H = num(must(/const PLINTH_H = ([\d.]+);/, "PLINTH_H")[1]);
const WALL_TOP = PLINTH_H + WALL_H;
const FLOOR_TOP = PLINTH_H + 0.08;
const CEIL_BOTTOM = WALL_TOP - 0.29 - 0.04;
const INSIDE_OFFSET = num(must(/const INSIDE_OFFSET = ([-\d.]+);/, "INSIDE_OFFSET")[1]);
const HOME_POS = must(/const HOME_POS = new THREE\.Vector3\(([^)]+)\);/, "HOME_POS")[1]
	.split(",")
	.map(Number);
const HOME_TARGET = must(/const HOME_TARGET = new THREE\.Vector3\(([^)]+)\);/, "HOME_TARGET")[1]
	.split(",")
	.map(Number);

function hallDef(id) {
	const re =
		/\{\s*id: "(\w+)",[\s\S]*?position: \[([-\d., ]+)\],\s*rotationY: ([-\d.]+),/g;
	for (const m of src.matchAll(re)) {
		if (m[1] === id) {
			return { position: m[2].split(",").map(Number), rotationY: num(m[3]) };
		}
	}
	throw new Error(`parse failed: ${id} hall def`);
}

function fovForAspect(aspect) {
	if (aspect >= 1.6) return 55;
	if (aspect >= 1.2) return 58;
	if (aspect >= 0.9) return 64;
	if (aspect >= 0.7) return 70;
	return 76;
}
function hallMatrix(hall) {
	return new THREE.Matrix4().compose(
		new THREE.Vector3(...hall.position),
		new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hall.rotationY, 0)),
		new THREE.Vector3(1, 1, 1),
	);
}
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
const CARD_TILT = -0.06;
// おみせのカードは0.62倍に縮小されている（park3d.ts の shop 分岐）。
// 高さ 0.68*0.62=0.4216m、半幅 0.25*0.62=0.155m。
function cardCorners(hall, x, groupY, z) {
	const m = hallMatrix(hall);
	const pts = [];
	const cos = Math.cos(CARD_TILT);
	const sin = Math.sin(CARD_TILT);
	for (const dx of [-0.155,0.155]) {
		for (const dy of [0, 0.4216]) {
			const ly = dy * cos - 0.02 * sin;
			const lz = dy * sin + 0.02 * cos;
			pts.push(new THREE.Vector3(x + dx, groupY + ly, z + lz).applyMatrix4(m));
		}
	}
	const cy = groupY + 0.2108 * cos - 0.02 * sin;
	const cz = z + 0.2635 * sin + 0.02 * cos;
	const center = new THREE.Vector3(x, cy, cz).applyMatrix4(m);
	return { corners: pts, center };
}
function ndcOf(p, camera) {
	const v = p.clone().project(camera);
	return { x: v.x, y: v.y, z: v.z, inside: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z >= -1 && v.z <= 1 };
}
const MARGIN = 0.95;
function insideMargin(ndc) {
	return Math.abs(ndc.x) <= MARGIN && Math.abs(ndc.y) <= MARGIN && ndc.z >= -1 && ndc.z <= 1;
}

console.log("== (1) booth-products.json：28本の商品データ ==");
check(Array.isArray(products) && products.length === 28, `商品が28本（実際 ${products.length}本）`);
const expectedPrices = {
	"osechi-tsume-memo": 680,
	"konya-shikomi-memo": 680,
	"mata-rainen-memo": 680,
	"kazoku-kinenbi-memo": 680,
	"wakecco-otetsudai-memo": 680,
	"mama-diet-app-paid": 980,
	"weaning-meal-maker": 980,
	"disaster-stock-check": 680,
	"school-prep-checklist": 680,
	"child-cost-simulator": 980,
	"bedtime-rhythm-timer": 680,
	"support-benefit-checker": 980,
	"indoor-play-ideas": 680,
	"quick-dinner-planner": 980,
	"cleanup-habit-tracker": 980,
	"vaccine-schedule": 980,
	"outing-packing-check": 680,
	"child-growth-record": 980,
	"mama-kakeibo": 980,
	"medicine-clinic-record": 680,
	"photo-envelope-memo": 680,
	"furusato-onestop-check": 680,
	"present-hiding-memo": 680,
	"winter-break-care-memo": 680,
	"fridge-yearend-memo": 680,
	"jitan-kyufu-memo": 680,
	"futari-ikukyu-14days-memo": 680,
	"hoikatsu-niji-memo": 680,
};
const seenUrls = new Set();
for (const p of products) {
	const okId = typeof p.id === "string" && p.id.length > 0;
	const okTitle = typeof p.title === "string" && p.title.includes("（ダウンロード版）");
	const okShort = typeof p.short === "string" && p.short.length > 0 && p.short.length <= 16;
	const okPrice = p.price === expectedPrices[p.id] && p.priceLabel === `¥${p.price}`;
	const okUrl =
		typeof p.boothUrl === "string" &&
		(/^https:\/\/mama-no-joho\.booth\.pm\/items\/\d+$/.test(p.boothUrl) ||
			// TODO: おせち詰め場所メモは出品後に items/<id> へ差し替える（仮置きはショップトップ）
			(p.id === "osechi-tsume-memo" && p.boothUrl === "https://mama-no-joho.booth.pm/")) &&
		!seenUrls.has(p.boothUrl);
	seenUrls.add(p.boothUrl);
	const okDesc = typeof p.description === "string" && p.description.length > 0;
	const coverPath = new URL(`../public${p.image}`, import.meta.url);
	const okImage = typeof p.image === "string" && p.image.startsWith("/assets/booth/") && existsSync(coverPath);
	check(
		okId && okTitle && okShort && okPrice && okUrl && okDesc && okImage,
		`${p.id}: 価格¥${p.price}・URL・カバー画像・説明あり（title=${okTitle} short=${okShort} price=${okPrice} url=${okUrl} image=${okImage}）`,
	);
}
check(
	products.reduce((a, p) => a + p.price, 0) === 21740,
	`28本の合計が ¥21,740（実際 ¥${products.reduce((a, p) => a + p.price, 0).toLocaleString()}）`,
);

console.log("\n== (2) park3d.ts：shop 館の定義と屋根 ==");
const shopHall = hallDef("shop");
console.log(`  shop hall pos=[${shopHall.position}] rotY=${shopHall.rotationY}`);
check(
	Math.abs(shopHall.position[0]) > 1 && shopHall.position[2] > -3,
	"おみせは広場の入口側（奥の列 z=-7 より手前）にあり、参道（x=0）を塞がない",
);
check(src.includes('signSub: "ママのお店はこちら"'), "立てかんばんの副題が「ママのお店はこちら」");
check(src.includes('facade: "/assets/park/hall-shop.jpg"'), "外観画像が hall-shop.jpg");
check(existsSync(new URL("../public/assets/park/hall-shop.jpg", import.meta.url)), "hall-shop.jpg が存在する");
// 屋根シルエットが他館と違うか
const allHalls = ["app", "notes", "contact", "shop"];
function gableSig(hall) {
	const m = src.match(
		new RegExp(`\\{\\s*id: "${hall}",[\\s\\S]*?rise: ([\\d.]+),\\s*eave: ([\\d.]+),`),
	);
	if (!m) throw new Error(`parse failed: ${hall} rise/eave`);
	const rise = num(m[1]);
	const eave = num(m[2]);
	const ridgeY = WALL_TOP + rise;
	const eaveX = WALL_W / 2 + eave;
	const ang = Math.atan2(rise + 0.12, eaveX);
	return `${ridgeY.toFixed(2)}/${eaveX.toFixed(2)}/${ang.toFixed(3)}`;
}
const sigs = new Map(allHalls.map((h) => [h, gableSig(h)]));
console.log(`  roof sigs: ${[...sigs.entries()].map(([k, v]) => `${k}=${v}`).join(" | ")}`);
check(new Set(sigs.values()).size === 4, "4館の屋根シルエットが互いに違う");
check(src.includes('shop: [{ x0: -0.85, x1: 0.85, z0: -1.5, z1: -0.8 }]'), "ROOM_OBSTACLES に shop のカウンター矩形がある");
check(src.includes('def.id === "shop"'), "buildInterior に shop 分岐がある");
check(src.includes('"hall-shop": "shop"') && src.includes('shop: "shop"'), "ディープリンク（#hall-shop / ?hall=shop）がある");

console.log("\n== (3) おみせのカード：32枠（4段×8列・0.62倍）がスポーン視界に収まるか ==");
const shopBlock = must(
	/\} else if \(def\.id === "shop"\) \{([\s\S]*?)\n\t\} else \{/,
	"shop branch",
)[1];
const shopXs = shopBlock
	.match(/const shopXs = \[([^\]]+)\];/)[1]
	.split(",")
	.map(Number);
const shopShelfYs = [...shopBlock.matchAll(/\{ xs: shopXs, shelfY: ([\d.]+) \}/g)].map((m) => num(m[1]));
const shopCardZ = num(shopBlock.match(/card\.position\.set\(x, row\.shelfY \+ 0\.03, ([-\d.]+)\)/)[1]);
console.log(`  shop xs=[${shopXs}] shelfY=[${shopShelfYs}] z=${shopCardZ}`);
check(shopXs.length === 8 && shopShelfYs.length === 4, "棚は4段×8列（32枚分）");
const CARD_HALF_W = 0.155; // 0.62倍に縮小したカードの半幅
const ROOM_INNER_X = WALL_W / 2 - 0.3;
const ROOM_INNER_Z = WALL_D / 2 - 0.3;
for (const x of shopXs) {
	for (const shelfY of shopShelfYs) {
		const top = shelfY + 0.03 + 0.4216;
		const ok =
			Math.abs(x) + CARD_HALF_W <= ROOM_INNER_X + 0.25 &&
			Math.abs(shopCardZ) <= ROOM_INNER_Z &&
			shelfY + 0.03 >= FLOOR_TOP - 0.01 &&
			top <= CEIL_BOTTOM;
		check(ok, `カード x=${x} shelfY=${shelfY} が部屋の範囲内・床の上・天井の下（上端 ${top.toFixed(2)}）`);
	}
}
for (const aspect of [1.78, 1.33]) {
	const camera = spawnCamera(shopHall, aspect);
	let allInside = true;
	let maxAbsX = 0;
	let maxAbsY = 0;
	let insideCount = 0;
	for (const shelfY of shopShelfYs) {
		for (const x of shopXs) {
			const { corners, center } = cardCorners(shopHall, x, shelfY + 0.03, shopCardZ);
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
		`  aspect ${aspect}: 32枠中 ${insideCount}/32 枚が4隅とも画角内 / 4隅の最大 |NDC x|=${maxAbsX.toFixed(3)} |NDC y|=${maxAbsY.toFixed(3)} （<= ${MARGIN} が合格）`,
	);
	check(allInside, `aspect ${aspect} でおみせの32枠のカードの4隅すべてが画角内（余裕 ${MARGIN}）`);
}
{
	const camera = spawnCamera(shopHall, 0.6);
	let insideCount = 0;
	for (const shelfY of shopShelfYs) {
		for (const x of shopXs) {
			const { center } = cardCorners(shopHall, x, shelfY + 0.03, shopCardZ);
			if (ndcOf(center, camera).inside) insideCount++;
		}
	}
	console.log(
		`  aspect 0.6（参考・失敗にしない）: 中心が画角内 ${insideCount}/32 枚。8枚並びは縦長画面では端が切れるため、ドラッグで見まわす設計。`,
	);
}

console.log("\n== (4) スポーン位置（部屋クランプ・カウンター） ==");
{
	const [, clampX0, clampX1] = must(
		/local\.x = THREE\.MathUtils\.clamp\(local\.x, ([-\d.]+), ([-\d.]+)\);/,
		"room clamp x",
	).map(Number);
	const [, clampZ0, clampZ1] = must(
		/local\.z = THREE\.MathUtils\.clamp\(local\.z, ([-\d.]+), ([-\d.]+)\);/,
		"room clamp z",
	).map(Number);
	const spawnLocal = new THREE.Vector3(0, EYE_Y, INSIDE_OFFSET);
	check(
		spawnLocal.x >= clampX0 && spawnLocal.x <= clampX1 && spawnLocal.z >= clampZ0 && spawnLocal.z <= clampZ1,
		`スポーン（0, ${INSIDE_OFFSET}）が部屋クランプ x[${clampX0},${clampX1}] z[${clampZ0},${clampZ1}] の内側`,
	);
	const obs = { x0: -0.85, x1: 0.85, z0: -1.5, z1: -0.8 };
	const r = 0.25;
	const insideInflated =
		spawnLocal.x > obs.x0 - r && spawnLocal.x < obs.x1 + r && spawnLocal.z > obs.z0 - r && spawnLocal.z < obs.z1 + r;
	check(!insideInflated, "スポーンがカウンターの膨らみ矩形の外");
}

console.log("\n== (5) 入口の案内板：初期視点で他館のかんばんと重ならないか ==");
{
	// 立てかんばんの画面上の矩形（verify-signs.mjs と同じ計算）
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
	function projectBox(camera, matrix, hw, hh, hd, cy) {
		let minX = Infinity,
			minY = Infinity,
			maxX = -Infinity,
			maxY = -Infinity;
		for (const sx of [-hw / 2, hw / 2]) {
			for (const sy of [cy - hh / 2, cy + hh / 2]) {
				for (const sz of [-hd / 2, hd / 2]) {
					const v = new THREE.Vector3(sx, sy, sz).applyMatrix4(matrix).project(camera);
					minX = Math.min(minX, v.x);
					maxX = Math.max(maxX, v.x);
					minY = Math.min(minY, v.y);
					maxY = Math.max(maxY, v.y);
				}
			}
		}
		return { minX, minY, maxX, maxY };
	}
	function signMatrix(hall) {
		const m = hallMatrix(hall);
		const local = new THREE.Matrix4().compose(
			new THREE.Vector3(hall.signX, 0, signZ(hall)),
			new THREE.Quaternion().setFromEuler(new THREE.Euler(0, hall.signRot, 0)),
			new THREE.Vector3(1, 1, 1),
		);
		return m.clone().multiply(local);
	}
	// 案内板：おみせの館ローカル (2.4, 0, 2.45)、回転 0.3、板 2.4x1.8x0.08、中心 y=1.4
	// （2026-12-03のライブ確認で見落とされたため 1.6x1.2 → 2.0x1.5 → 2.4x1.8 に大型化。
	// 初期視点19mではそれでも読めないので、板は近づいて読むもの。
	// 初期視点での情報は入館直後に自動表示されるHTMLパネルが担う）
	const infoMatrix = hallMatrix(shopHall).multiply(
		new THREE.Matrix4().compose(
			new THREE.Vector3(2.4, 0, 2.45),
			new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3, 0)),
			new THREE.Vector3(1, 1, 1),
		),
	);
	let okAll = true;
	for (const aspect of [2.19, 1.83, 1.33, 1.0, 0.7, 0.59]) {
		const camera = new THREE.PerspectiveCamera(fovForAspect(aspect), aspect, 0.1, 120);
		camera.position.set(...HOME_POS);
		camera.lookAt(new THREE.Vector3(...HOME_TARGET));
		camera.updateMatrixWorld(true);
		const info = projectBox(camera, infoMatrix, 2.4, 1.8, 0.08, 1.4);
		const inFrame = info.minX >= -1 && info.maxX <= 1 && info.minY >= -1 && info.maxY <= 1;
		let overlapMsg = "重なりなし";
		for (const h of halls) {
			const b = projectBox(camera, signMatrix(h), boardW, boardH, 0.1, boardY);
			const m = 0.01;
			const overlap =
				info.minX - m < b.maxX && b.minX - m < info.maxX && info.minY - m < b.maxY && b.minY - m < info.maxY;
			if (overlap) {
				overlapMsg = `重なりあり: 案内板 × ${h.id}のかんばん`;
				okAll = false;
			}
		}
		if (!inFrame) {
			overlapMsg += " / 案内板が画角外";
			okAll = false;
		}
		console.log(
			`  aspect ${aspect}: ${overlapMsg} | 案内板 x[${info.minX.toFixed(2)},${info.maxX.toFixed(2)}] y[${info.minY.toFixed(2)},${info.maxY.toFixed(2)}]`,
		);
	}
	check(okAll, "全アスペクトで案内板が他のかんばんと重ならず画角内");
}

console.log("\n== (6) ソース検査：ボタン・park-data・ナビ・リダイレクト・パネル ==");
check(indexSrc.includes('data-enter-hall="shop"'), 'index.astro に「おみせに入る」ボタンがある');
check(indexSrc.includes("products: boothProducts.map"), "index.astro の park-data に products がある");
check(indexSrc.includes('import boothProducts from "../data/booth-products.json"'), "index.astro が booth-products.json を読む");
check(baseSrc.includes('label: "おみせ"') && baseSrc.includes('url: "/shop"'), "Base.astro のナビに「おみせ」(/shop) が追加されている");
{
	const primary = seed.menus?.find((m) => m.name === "primary");
	const shopItem = primary?.items?.find((i) => i.label === "おみせ");
	check(!!shopItem && shopItem.url === "/shop", "seed.json の primary メニューに「おみせ」(/shop) がある");
}
check(shopRedirect.includes('Astro.redirect("/?hall=shop", 302)'), "/shop が /?hall=shop へ 302 リダイレクトする");
check(panelsSrc.includes('shop: { name: "おみせ"'), "park-panels.ts の HALL_META に shop がある");
check(panelsSrc.includes("function openProduct"), "park-panels.ts に openProduct がある");
check(panelsSrc.includes('"park:open-product"'), "park-panels.ts が park:open-product を受け取る");
check(panelsSrc.includes("BOOTHで買う"), "商品パネルに「BOOTHで買う」ボタンがある");
check(src.includes('"park:open-product"'), "park3d.ts が商品カードのクリックで park:open-product を送る");
check(src.includes("makeInfoBoardTexture"), "park3d.ts に案内板の描画がある");
check(src.includes("おみせのごあんない"), "案内板に「おみせのごあんない」がある");
check(src.includes("new THREE.BoxGeometry(2.4, 1.8, 0.08)"), "案内板が 2.4x1.8m に大型化されている");
check(src.includes("infoBoard"), "park3d.ts に案内板の目印（infoBoard）がある");
check(src.includes('"park:open-shop-info"'), "park3d.ts が案内板のクリックで park:open-shop-info を送る");
check(panelsSrc.includes("function openShopInfo"), "park-panels.ts に openShopInfo（ごあんないパネル）がある");
check(panelsSrc.includes("おみせのごあんない"), "park-panels.ts のごあんないパネルにタイトルがある");
for (const s of [
	"ママの毎日に、ちょっと楽になる道具を置いています😊",
	"どれも買い切り。買ったあとはずっと使えます。",
	"気になるカードの「BOOTHで買う」から、BOOTHのお店へどうぞ。",
]) {
	check(panelsSrc.includes(s), `ごあんないの文案がある: ${s.slice(0, 12)}…`);
}
check(panelsSrc.includes("shopInfoShown"), "park-panels.ts がおみせ初回入館時の自動表示をする");
check(panelsSrc.includes('"park:open-shop-info"'), "park-panels.ts が park:open-shop-info を受け取る");

console.log(failures.length ? `\nRESULT: FAIL (${failures.length}件)` : "\nRESULT: PASS");
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
