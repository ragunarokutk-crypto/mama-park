import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export type HallId = "app" | "notes" | "contact" | "shop";

/**
 * 本物の建築として建てる3Dパーク。
 * 館は「絵を貼った箱」ではなく、切妻屋根・ポーチ・柱・石段・
 * 開口のある壁・室内（床・天井・梁・棚・展示カード）を持つ構造物。
 * ファサードJPGは壁の仕上げとして残すが、建物の形はジオメトリが担う。
 */

export interface HallDef {
	id: HallId;
	name: string;
	wall: string;
	roof: string;
	accent: string;
	/** 館の正面イラスト（public/assets/park の JPG）— 壁の仕上げ */
	facade: string;
	position: [number, number, number];
	rotationY: number;
	/** 立てかんばんの横位置（館ローカル） */
	signX: number;
	/** 立てかんばんの向き */
	signRot: number;
	/** 立てかんばんの奥行位置（館ローカルz。未指定なら 2.45）。
	 *  おみせだけ 3.05：ポーチの柱（z=2.7）が看板の右端を隠すため、
	 *  看板を柱より前に出す。柱より手前に出れば、正面のどの視点からも
	 *  柱が看板を隠すことは幾何学的にありえない（verify-sign-occlusion 参照）。 */
	signZ?: number;
	/** 立てかんばんの館名の下に添える副題（おみせだけ。「ママのお店はこちら」） */
	signSub?: string;
	/** 切妻屋根の棟の高さ（壁の上端からの立ち上がり） */
	rise: number;
	/** 軒の出（壁面からの張り出し） */
	eave: number;
	/** 屋根の個性 */
	roofStyle: "steep" | "wide" | "shrine";
}

export const HALLS: HallDef[] = [
	{
		id: "app",
		name: "遊び館",
		wall: "#f7c6d3",
		roof: "#d96a7e",
		accent: "#c7526a",
		facade: "/assets/park/hall-app.jpg",
		position: [-6.4, 0, -7],
		rotationY: 0.38,
		signX: 2.4,
		signRot: -0.3,
		rise: 1.7,
		eave: 0.65,
		roofStyle: "steep",
	},
	{
		id: "notes",
		name: "読み物館",
		wall: "#fdeec9",
		roof: "#e8a94e",
		accent: "#b97f2a",
		facade: "/assets/park/hall-notes.jpg",
		position: [0, 0, -10.5],
		rotationY: 0,
		signX: 2.4,
		signRot: -0.3,
		rise: 1.1,
		eave: 1.0,
		roofStyle: "wide",
	},
	{
		id: "contact",
		name: "奥の院",
		wall: "#ddd3f0",
		roof: "#9b8cd6",
		accent: "#6f5bb5",
		facade: "/assets/park/hall-contact.jpg",
		position: [6.4, 0, -7],
		rotationY: -0.38,
		signX: 2.4,
		signRot: 0.3,
		rise: 1.45,
		eave: 0.85,
		roofStyle: "shrine",
	},
	{
		id: "shop",
		name: "おみせ",
		wall: "#fde3d0",
		roof: "#e07856",
		accent: "#b6542f",
		facade: "/assets/park/hall-shop.jpg",
		// 広場の入口近く、参道の右手。初めて来た人がすぐ見つけられるよう、
		// 参道に面して斜めに構える。読み物館の並び（広場の奥）ではなく入口側に
		// 置くのは、奥の列は既存の3館で埋まっていて後ろに置くと隠れてしまうため。
		// [8.6, 0, 3.5] だと立てかんばんが縦長画面で画角外に出るため、看板が
		// 全アスペクトで画角に入る [6.5, 0, 0] に寄せる（verify-signs 参照）。
		// 看板は参道側（signX -2.4）に置く。
		position: [6.5, 0, 0],
		rotationY: -0.79,
		signX: -2.4,
		signRot: 0.3,
		// 柱（館ローカル x=-0.95, z=2.7）が看板の右端を隠すため、看板を
		// 柱より前（z=3.05）に出す。2026-12-04のライブ確認で、広場中心・
		// 南西・南・東のどの方角からも柱が「おみせ」の「せ」と副題の
		// 「ちら」を隠すことが確認された。レイキャスト検証
		// （tmp/verify-sign-occlusion.mjs）で再現・修正確認済み。
		signZ: 3.05,
		signSub: "ママのお店はこちら",
		rise: 1.3,
		eave: 0.8,
		roofStyle: "wide",
	},
];

// ---- 寸法（館ローカル。x=幅、z=奥行、正面=+z、y=0は地面） ----
export const WALL_W = 4.4;
export const WALL_D = 3.6;
export const WALL_H = 3.0;
export const WALL_T = 0.3;
export const PLINTH_H = 0.35;
export const WALL_TOP = PLINTH_H + WALL_H; // 3.35
export const DOOR_W = 1.2;
export const DOOR_H = 2.2;
export const EYE_Y = 1.7;
/** 入館直後に立つ位置（館ローカルz。正面=+z）。
 *  ドアを入ってすぐの位置にする。棚までの距離を稼ぐことで、遊び館の
 *  ゲームカード4枚が入館直後の1画面に収まる。机・読書机の衝突判定
 *  （膨らみ後の z1 は遊び館 1.03、読み物館 1.20）の外、かつ
 *  部屋クランプ（z <= 1.42）と正面の壁の内面（z=1.5）の内側に入る 1.3 を選んだ。
 *  部屋の中央は机が占めているため、ドア際より奥にスポーンを置くと
 *  家具の膨らみ矩形の中に入って押し出されてしまう。 */
export const INSIDE_OFFSET = 1.3;
export const HOME_POS = new THREE.Vector3(0, 8, 20);
export const HOME_TARGET = new THREE.Vector3(0, 2, -5);

/** 画面が細いほど視野を広げ、どの幅でも3館と看板が画角に入るようにする */
function fovForAspect(aspect: number): number {
	if (aspect >= 1.6) return 55;
	if (aspect >= 1.2) return 58;
	if (aspect >= 0.9) return 64;
	if (aspect >= 0.7) return 70;
	return 76;
}

// ---- テクスチャ ----

const textureLoader = new THREE.TextureLoader();

function loadFacadeTexture(url: string): THREE.Texture {
	const tex = textureLoader.load(url);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.anisotropy = 4;
	return tex;
}

/** 立てかんばん用のテクスチャ（館名を大きく、副題があればその下に小さく描く） */
function makeSignTexture(nameJa: string, accent: string, sub?: string): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 640;
	canvas.height = 360;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = "#fffdf6";
	ctx.beginPath();
	ctx.roundRect(8, 8, 624, 344, 36);
	ctx.fill();
	ctx.strokeStyle = accent;
	ctx.lineWidth = 10;
	ctx.beginPath();
	ctx.roundRect(14, 14, 612, 332, 28);
	ctx.stroke();
	ctx.fillStyle = "#4a3230";
	ctx.font = "700 145px 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', sans-serif";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(nameJa, 320, sub ? 150 : 182);
	if (sub) {
		// 副題は端で切れないよう、両端に40px以上の余白を確保する
		// （9文字×60px=540pxを中央に置くと 50..590 に収まる）。
		// 2026-12-03のライブ確認では参道から19mで副題が小さく見え、
		// 端で切れているように見えたが、テクスチャ内では切れていない。
		ctx.font = "700 60px 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', sans-serif";
		ctx.fillText(sub, 320, 268);
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
}

/** 床板の木目テクスチャ（キャンバスで描く） */
function makeWoodTexture(): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 256;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = "#c99e6f";
	ctx.fillRect(0, 0, 256, 256);
	const shades = ["#c2925f", "#d4ab7d", "#bd8a56", "#cfa173"];
	for (let row = 0; row < 8; row++) {
		ctx.fillStyle = shades[row % shades.length];
		ctx.fillRect(0, row * 32, 256, 32);
		ctx.fillStyle = "rgba(90, 60, 30, 0.35)";
		ctx.fillRect(0, row * 32, 256, 2);
		// 板の継ぎ目
		const seamX = (row * 97) % 256;
		ctx.fillRect(seamX, row * 32, 2, 32);
		// 木目のにじみ
		ctx.strokeStyle = "rgba(120, 80, 40, 0.18)";
		ctx.lineWidth = 1;
		for (let k = 0; k < 3; k++) {
			ctx.beginPath();
			const y = row * 32 + 8 + k * 8;
			ctx.moveTo(0, y);
			ctx.bezierCurveTo(80, y + 3, 170, y - 3, 256, y);
			ctx.stroke();
		}
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.wrapS = THREE.RepeatWrapping;
	texture.wrapT = THREE.RepeatWrapping;
	texture.repeat.set(2, 2);
	return texture;
}

/** テキストを折り返す（日本語は文字単位で区切る） */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
	const lines: string[] = [];
	let line = "";
	for (const ch of text) {
		const next = line + ch;
		if (ctx.measureText(next).width > maxWidth && line.length > 0) {
			lines.push(line);
			line = ch;
		} else {
			line = next;
		}
	}
	if (line) lines.push(line);
	return lines.slice(0, 3);
}

export interface ParkItem {
	title: string;
	url: string;
	badge: string;
	kind?: "game" | "article" | "contact" | "diet" | "product";
	/** ゲームID・記事slug・連絡先ID・商品ID。館内パネルを開くための識別子 */
	id?: string;
	/** 記事のslug。park-dataの記事は slug で来る（id は付かない）ため、id が無ければこちらを識別子にする */
	slug?: string;
	/** 商品カードのカバー画像（public/assets/booth の JPG）。ある場合だけ商品レイアウトになる */
	imageUrl?: string;
	/** カードに描く短い商品名（正式タイトルはパネルで出す） */
	short?: string;
	/** パネルに表示するひとこと説明 */
	description?: string;
}

/** 室内の展示カードの表面（タイトル＋バッジを描く）。
 *  商品カード（imageUrl あり）はカバー画像つきのレイアウトになる。
 *  画像は非同期で読み込むため、読み込み前は色面を描いておき、
 *  読み込めたら描き直して needsUpdate を立てる。 */
function makeCardTexture(item: ParkItem, accent: string): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 352;
	const ctx = canvas.getContext("2d")!;
	let cover: HTMLImageElement | null = null;

	function drawCover() {
		if (!cover) {
			// 読み込み前・失敗時は色面だけ（カードが空にならないように）
			ctx.fillStyle = accent;
			ctx.globalAlpha = 0.25;
			ctx.fillRect(16, 66, 224, 142);
			ctx.globalAlpha = 1;
			return;
		}
		// カバー画像を 224x142 の枠に cover で収める
		const tw = 224;
		const th = 142;
		const ta = tw / th;
		const sa = cover.naturalWidth / cover.naturalHeight;
		let sw = cover.naturalWidth;
		let sh = cover.naturalHeight;
		let sx = 0;
		let sy = 0;
		if (sa > ta) {
			sw = sh * ta;
			sx = (cover.naturalWidth - sw) / 2;
		} else {
			sh = sw / ta;
			sy = (cover.naturalHeight - sh) / 2;
		}
		ctx.drawImage(cover, sx, sy, sw, sh, 16, 66, tw, th);
	}

	function draw() {
		// 背景
		ctx.fillStyle = "#fffdf6";
		ctx.fillRect(0, 0, 256, 352);
		// 上部の色帯（商品は価格がバッジ）
		ctx.fillStyle = accent;
		ctx.fillRect(0, 0, 256, 58);
		ctx.fillStyle = "#fffdf6";
		ctx.font = "700 26px 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', sans-serif";
		ctx.textAlign = "left";
		ctx.textBaseline = "middle";
		ctx.fillText(item.badge, 16, 31);
		if (item.imageUrl) {
			drawCover();
			// 短い商品名（正式タイトルはパネルで出す）
			ctx.fillStyle = "#4a3230";
			ctx.font = "700 28px 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', sans-serif";
			const lines = wrapText(ctx, item.short ?? item.title, 224).slice(0, 2);
			let y = 240;
			for (const line of lines) {
				ctx.fillText(line, 16, y);
				y += 36;
			}
		} else {
			// タイトル
			ctx.fillStyle = "#4a3230";
			ctx.font = "700 30px 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', sans-serif";
			const lines = wrapText(ctx, item.title, 224);
			let y = 96;
			for (const line of lines) {
				ctx.fillText(line, 16, y);
				y += 40;
			}
		}
		// 下部の案内
		ctx.fillStyle = "#8a7a72";
		ctx.font = "400 22px 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', sans-serif";
		ctx.fillText("タップで開く", 16, item.imageUrl ? 330 : 318);
	}

	draw();
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 4;
	if (item.imageUrl) {
		const img = new Image();
		img.onload = () => {
			cover = img;
			draw();
			texture.needsUpdate = true;
		};
		img.src = item.imageUrl;
	}
	return texture;
}

// ---- 壁の開口計算（テスト用にexport） ----

export interface WallRect {
	x0: number;
	y0: number;
	w: number;
	h: number;
}

export interface Opening {
	x0: number;
	x1: number;
	y0: number;
	y1: number;
}

/**
 * 壁（幅W・高さH、左下原点）に矩形の開口をあけたとき、残る矩形の一覧を返す。
 * 開口はドアや窓の位置。返る矩形は壁のセグメント（箱）になる。
 */
export function wallRects(W: number, H: number, openings: Opening[]): WallRect[] {
	const ys = [0, H, ...openings.flatMap((o) => [o.y0, o.y1])].sort((a, b) => a - b);
	const rects: WallRect[] = [];
	for (let i = 0; i < ys.length - 1; i++) {
		const y0 = ys[i];
		const y1 = ys[i + 1];
		if (y1 - y0 < 0.001) continue;
		const bandOpenings = openings.filter((o) => o.y0 <= y0 + 0.001 && o.y1 >= y1 - 0.001);
		const xs = [0, W, ...bandOpenings.flatMap((o) => [o.x0, o.x1])].sort((a, b) => a - b);
		for (let j = 0; j < xs.length - 1; j++) {
			const x0 = xs[j];
			const x1 = xs[j + 1];
			if (x1 - x0 < 0.001) continue;
			const cx = (x0 + x1) / 2;
			const covered = bandOpenings.some((o) => cx >= o.x0 - 0.001 && cx <= o.x1 + 0.001);
			if (!covered) rects.push({ x0, y0, w: x1 - x0, h: y1 - y0 });
		}
	}
	return rects;
}

/** 切妻屋根の斜面の寸法（棟・軒先の座標、斜面の長さと角度） */
export function gableSlabGeometry(W: number, rise: number, eave: number, wallTop: number, D: number) {
	const ridge = { x: 0, y: wallTop + rise };
	const eaveL = { x: -(W / 2 + eave), y: wallTop - 0.12 };
	const eaveR = { x: W / 2 + eave, y: wallTop - 0.12 };
	const len = Math.hypot(ridge.x - eaveL.x, ridge.y - eaveL.y);
	const ang = Math.atan2(ridge.y - eaveL.y, ridge.x - eaveL.x);
	return { ridge, eaveL, eaveR, len, ang, depth: D + 2 * eave };
}

/** 館の前方向（ローカル+zをワールドに回したもの） */
function hallForward(def: HallDef): THREE.Vector3 {
	return new THREE.Vector3(Math.sin(def.rotationY), 0, Math.cos(def.rotationY));
}

/** 入館の歩行ルート（位置のウェイポイント）。地面の高さ（目線1.7m）で歩く。 */
export function enterWaypoints(def: HallDef, from: THREE.Vector3): THREE.Vector3[] {
	const pos = new THREE.Vector3(...def.position);
	const fwd = hallForward(def);
	const door = pos.clone().addScaledVector(fwd, WALL_D / 2);
	const approach = pos.clone().addScaledVector(fwd, WALL_D / 2 + 3);
	const inside = pos.clone().addScaledVector(fwd, INSIDE_OFFSET);
	const pts: THREE.Vector3[] = [
		from.clone(),
		new THREE.Vector3(0, EYE_Y, 12),
		new THREE.Vector3(0, EYE_Y, 4),
	];
	if (Math.abs(def.position[0]) > 1) {
		pts.push(new THREE.Vector3(Math.sign(def.position[0]) * 2.5, EYE_Y, 0));
	}
	pts.push(
		approach.clone().setY(EYE_Y),
		door.clone().setY(EYE_Y),
		inside.clone().setY(EYE_Y),
	);
	return pts;
}

/** 退館の歩行ルート（室内→参道→ホーム位置） */
export function exitWaypoints(def: HallDef): THREE.Vector3[] {
	const pos = new THREE.Vector3(...def.position);
	const fwd = hallForward(def);
	const door = pos.clone().addScaledVector(fwd, WALL_D / 2);
	const approach = pos.clone().addScaledVector(fwd, WALL_D / 2 + 3);
	const inside = pos.clone().addScaledVector(fwd, INSIDE_OFFSET);
	return [
		inside.clone().setY(EYE_Y),
		door.clone().setY(EYE_Y),
		approach.clone().setY(EYE_Y),
		new THREE.Vector3(0, EYE_Y, 2),
		new THREE.Vector3(0, EYE_Y, 10),
		HOME_POS.clone(),
	];
}

/** 室内でのカメラ位置を部屋の内側に収める（館ローカル座標でクランプ）。
 *  xは±1.7まで（壁の内面±1.9から余裕を取る）。±1.55だと机の脇が
 *  5cmしか残らず机の向こう側へ回り込めなかったため広げた。 */
export function clampRoomPosition(
	group: THREE.Group,
	pos: THREE.Vector3,
): THREE.Vector3 {
	const local = group.worldToLocal(pos.clone());
	local.x = THREE.MathUtils.clamp(local.x, -1.7, 1.7);
	local.z = THREE.MathUtils.clamp(local.z, -1.2, 1.42);
	local.y = EYE_Y;
	return group.localToWorld(local);
}

/** 室内の家具の占有矩形（館ローカル座標）。カメラがテーブル・カウンターにめり込まないためのもの */
export interface RoomRect {
	x0: number;
	x1: number;
	z0: number;
	z1: number;
}
export const ROOM_OBSTACLES: Record<HallId, RoomRect[]> = {
	app: [{ x0: -1.25, x1: 1.25, z0: -0.18, z1: 0.78 }],
	notes: [{ x0: -0.85, x1: 0.85, z0: 0.05, z1: 0.95 }],
	contact: [{ x0: -0.85, x1: 0.85, z0: -1.5, z1: -0.8 }],
	// おみせ：背面のカウンター（奥の院と同じ形）
	shop: [{ x0: -0.85, x1: 0.85, z0: -1.5, z1: -0.8 }],
};

/** 館ローカル座標の点を、家具の矩形（radius だけ膨らませたもの）の外へ押し出す。
 *  押し出しは侵入が最も浅い軸方向に行う。 */
export function collideObstacles(
	local: THREE.Vector3,
	obstacles: RoomRect[],
	radius = 0.25,
): THREE.Vector3 {
	for (const o of obstacles) {
		const x0 = o.x0 - radius;
		const x1 = o.x1 + radius;
		const z0 = o.z0 - radius;
		const z1 = o.z1 + radius;
		if (local.x > x0 && local.x < x1 && local.z > z0 && local.z < z1) {
			const dxl = local.x - x0;
			const dxr = x1 - local.x;
			const dzl = local.z - z0;
			const dzr = z1 - local.z;
			const m = Math.min(dxl, dxr, dzl, dzr);
			if (m === dxl) local.x = x0;
			else if (m === dxr) local.x = x1;
			else if (m === dzl) local.z = z0;
			else local.z = z1;
		}
	}
	return local;
}

// ---- 壁・屋根・ドア・ポーチ（本物の建築パーツ） ----

/** 開口付きの壁を、残る矩形の箱の集まりとして建てる。
 *  facadeTex がある場合は正面（+z面）にだけイラストを貼る。
 *  イラストは壁全体にまたがるよう、矩形ごとにUVをずらして割り当てる。 */
function buildWall(
	W: number,
	H: number,
	openings: Opening[],
	facadeUrl: string | null,
	plainMat: THREE.Material,
	depth: number,
): THREE.Group {
	const g = new THREE.Group();
	for (const r of wallRects(W, H, openings)) {
		const geo = new THREE.BoxGeometry(r.w, r.h, depth);
		let mat: THREE.Material | THREE.Material[];
		if (facadeUrl) {
			// 矩形ごとに別々に読み込む（cloneだと読み込み前の画像が空になるため）。
			// 同じURLはブラウザのキャッシュで1回だけ読まれる。
			const t = loadFacadeTexture(facadeUrl);
			t.repeat.set(r.w / W, r.h / H);
			t.offset.set(r.x0 / W, r.y0 / H);
			const face = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
			mat = [plainMat, plainMat, plainMat, plainMat, face, plainMat];
		} else {
			mat = plainMat;
		}
		const m = new THREE.Mesh(geo, mat);
		m.position.set(r.x0 + r.w / 2 - W / 2, r.y0 + r.h / 2, 0);
		m.castShadow = true;
		m.receiveShadow = true;
		g.add(m);
	}
	return g;
}

/** 星形（屋根の飾り用） */
function starShape(R: number, r: number): THREE.Shape {
	const s = new THREE.Shape();
	for (let i = 0; i < 10; i++) {
		const rad = i % 2 === 0 ? R : r;
		const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
		const x = Math.cos(a) * rad;
		const y = Math.sin(a) * rad;
		if (i === 0) s.moveTo(x, y);
		else s.lineTo(x, y);
	}
	s.closePath();
	return s;
}

/** 切妻屋根：三角の切妻＋斜面2枚＋棟木＋鼻隠し。館ごとに勾配・軒の出・飾りを変える。 */
function buildGableRoof(
	def: HallDef,
	wallMat: THREE.Material,
	roofMat: THREE.Material,
	woodMat: THREE.Material,
	goldMat: THREE.Material,
): THREE.Group {
	const g = new THREE.Group();
	const { rise, eave } = def;

	// 切妻（三角の壁）。押出ジオメトリで三角柱にする
	const shape = new THREE.Shape();
	shape.moveTo(-WALL_W / 2, 0);
	shape.lineTo(WALL_W / 2, 0);
	shape.lineTo(0, rise);
	shape.closePath();
	const prismGeo = new THREE.ExtrudeGeometry(shape, { depth: WALL_D, bevelEnabled: false });
	prismGeo.translate(0, 0, -WALL_D / 2);
	const prism = new THREE.Mesh(prismGeo, wallMat);
	prism.position.y = WALL_TOP;
	prism.castShadow = true;
	prism.receiveShadow = true;
	g.add(prism);

	// 屋根の斜面2枚（軒が壁より張り出す）
	const { ridge, eaveL, eaveR, len, ang, depth } = gableSlabGeometry(
		WALL_W,
		rise,
		eave,
		WALL_TOP,
		WALL_D,
	);
	const slabGeo = new THREE.BoxGeometry(len, 0.12, depth);
	const left = new THREE.Mesh(slabGeo, roofMat);
	left.position.set((ridge.x + eaveL.x) / 2, (ridge.y + eaveL.y) / 2, 0);
	left.rotation.z = ang;
	left.castShadow = true;
	left.receiveShadow = true;
	const right = new THREE.Mesh(slabGeo, roofMat);
	right.position.set((ridge.x + eaveR.x) / 2, (ridge.y + eaveR.y) / 2, 0);
	right.rotation.z = -ang;
	right.castShadow = true;
	right.receiveShadow = true;
	g.add(left, right);

	// 棟木（棟に沿う木材）
	const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, depth + 0.15), woodMat);
	ridgeBeam.position.set(0, WALL_TOP + rise + 0.02, 0);
	ridgeBeam.castShadow = true;
	g.add(ridgeBeam);

	// 鼻隠し（軒先の縦板）
	for (const e of [eaveL, eaveR]) {
		const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, depth), woodMat);
		fascia.position.set(e.x, e.y - 0.08, 0);
		g.add(fascia);
	}

	// 館ごとの屋根の個性
	if (def.roofStyle === "steep") {
		// 遊び館：棟の両端に金の星の飾り
		const starGeo = new THREE.ExtrudeGeometry(starShape(0.22, 0.09), {
			depth: 0.08,
			bevelEnabled: false,
		});
		for (const z of [-(depth / 2) - 0.05, depth / 2 - 0.03]) {
			const star = new THREE.Mesh(starGeo, goldMat);
			star.position.set(0, WALL_TOP + rise + 0.28, z);
			star.castShadow = true;
			g.add(star);
		}
	} else if (def.roofStyle === "shrine") {
		// 奥の院：軒先の四隅を反り上げる
		for (const sx of [-1, 1]) {
			for (const sz of [-1, 1]) {
				const tip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.4), roofMat);
				tip.position.set(
					sx * (WALL_W / 2 + eave - 0.1),
					WALL_TOP - 0.02,
					sz * (depth / 2 - 0.15),
				);
				tip.rotation.z = -sx * 0.5;
				tip.rotation.x = sz * 0.28;
				tip.castShadow = true;
				g.add(tip);
			}
		}
	}
	return g;
}

/** ポーチの上の小さな切妻屋根（読み物館用。棟がポーチの幅方向に走る） */
function buildMiniGable(
	width: number,
	depth: number,
	rise: number,
	roofMat: THREE.Material,
	wallMat: THREE.Material,
): THREE.Group {
	const g = new THREE.Group();
	const shape = new THREE.Shape();
	shape.moveTo(-width / 2, 0);
	shape.lineTo(width / 2, 0);
	shape.lineTo(0, rise);
	shape.closePath();
	const prismGeo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
	prismGeo.translate(0, 0, -depth / 2);
	const prism = new THREE.Mesh(prismGeo, wallMat);
	prism.castShadow = true;
	g.add(prism);
	const { ridge, eaveL, eaveR, len, ang } = gableSlabGeometry(width, rise, 0.25, 0, depth);
	const slabGeo = new THREE.BoxGeometry(len, 0.08, depth + 0.5);
	const left = new THREE.Mesh(slabGeo, roofMat);
	left.position.set((ridge.x + eaveL.x) / 2, (ridge.y + eaveL.y) / 2, 0);
	left.rotation.z = ang;
	left.castShadow = true;
	const right = new THREE.Mesh(slabGeo, roofMat);
	right.position.set((ridge.x + eaveR.x) / 2, (ridge.y + eaveR.y) / 2, 0);
	right.rotation.z = -ang;
	right.castShadow = true;
	g.add(left, right);
	return g;
}

/** 窓の建具（開口に付ける）：枠・敷居・ガラス・桟。ガラスは壁の厚みの真ん中にあり、枠より奥まっている */
function buildWindowDressing(
	w: number,
	h: number,
	creamMat: THREE.Material,
	woodMat: THREE.Material,
	glassMat: THREE.Material,
): THREE.Group {
	const g = new THREE.Group();
	const frameT = 0.09;
	// 枠（上下左右）
	const top = new THREE.Mesh(new THREE.BoxGeometry(w + frameT * 2, frameT, 0.38), creamMat);
	top.position.set(0, h / 2 + frameT / 2, 0);
	const bottom = new THREE.Mesh(new THREE.BoxGeometry(w + frameT * 2, frameT, 0.38), creamMat);
	bottom.position.set(0, -h / 2 - frameT / 2, 0);
	const leftF = new THREE.Mesh(new THREE.BoxGeometry(frameT, h, 0.38), creamMat);
	leftF.position.set(-w / 2 - frameT / 2, 0, 0);
	const rightF = new THREE.Mesh(new THREE.BoxGeometry(frameT, h, 0.38), creamMat);
	rightF.position.set(w / 2 + frameT / 2, 0, 0);
	// 敷居（少し張り出す）
	const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.08, 0.42), woodMat);
	sill.position.set(0, -h / 2 - frameT - 0.02, 0.08);
	// ガラス（壁の厚みの真ん中＝枠の表面より0.15奥）
	const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
	glass.position.set(0, 0, -0.04);
	// 桟（十字）
	const mullV = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.04), woodMat);
	mullV.position.set(0, 0, 0.02);
	const mullH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.04), woodMat);
	mullH.position.set(0, 0, 0.02);
	for (const m of [top, bottom, leftF, rightF, sill, glass, mullV, mullH]) {
		m.castShadow = true;
		g.add(m);
	}
	return g;
}

/** ドアまわり：枠・敷居・蝶番付きのドア（開閉する）。返す pivot を回すとドアが開く。 */
function buildDoor(
	def: HallDef,
	woodMat: THREE.Material,
	doorMat: THREE.Material,
	knobMat: THREE.Material,
): { group: THREE.Group; pivot: THREE.Group } {
	const g = new THREE.Group();
	// 枠（両脇の柱＋まぐさ）
	for (const x of [-0.66, 0.66]) {
		const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.12, DOOR_H + 0.14, 0.36), woodMat);
		jamb.position.set(x, PLINTH_H + (DOOR_H + 0.14) / 2, WALL_D / 2 - WALL_T / 2);
		jamb.castShadow = true;
		g.add(jamb);
	}
	const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.16, 0.36), woodMat);
	lintel.position.set(0, PLINTH_H + DOOR_H + 0.08, WALL_D / 2 - WALL_T / 2);
	lintel.castShadow = true;
	g.add(lintel);
	// 敷居
	const threshold = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.07, 0.44), woodMat);
	threshold.position.set(0, PLINTH_H + 0.02, WALL_D / 2 - WALL_T / 2);
	g.add(threshold);

	// ドア本体（蝶番は左端）。室内側に開く
	const pivot = new THREE.Group();
	pivot.position.set(-DOOR_W / 2, PLINTH_H, WALL_D / 2 - WALL_T / 2);
	const slab = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W - 0.06, DOOR_H - 0.06, 0.07), doorMat);
	slab.position.set((DOOR_W - 0.06) / 2, (DOOR_H - 0.06) / 2, 0);
	slab.castShadow = true;
	slab.userData.door = def.id;
	pivot.add(slab);
	// ドアの面取りパネル（2枚）
	for (const y of [0.62, 1.52]) {
		const panel = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.68, 0.025), woodMat);
		panel.position.set((DOOR_W - 0.06) / 2, y, 0.045);
		pivot.add(panel);
	}
	// 取っ手
	const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), knobMat);
	knob.position.set(DOOR_W - 0.22, 1.05, 0.07);
	knob.userData.door = def.id;
	pivot.add(knob);
	g.add(pivot);
	return { group: g, pivot };
}

/** ポーチ：石段・柱・ポーチ屋根 */
function buildPorch(
	def: HallDef,
	stoneMat: THREE.Material,
	woodMat: THREE.Material,
	roofMat: THREE.Material,
	wallMat: THREE.Material,
): THREE.Group {
	const g = new THREE.Group();
	// 石段3段（地面→土台の上）
	const stepGeo = new THREE.BoxGeometry(2.0, 0.12, 0.42);
	const steps: Array<[number, number]> = [
		[2.55, 0.06],
		[2.32, 0.18],
		[2.1, 0.3],
	];
	for (const [z, y] of steps) {
		const step = new THREE.Mesh(stepGeo, stoneMat);
		step.position.set(0, y, z);
		step.castShadow = true;
		step.receiveShadow = true;
		g.add(step);
	}
	// 柱2本（土台の上に立つ）。切妻ポーチ（wide）は屋根裏が高いので柱も高くし、屋根に届かせる
	const colH = def.roofStyle === "wide" ? 2.8 : 2.5;
	for (const x of [-0.95, 0.95]) {
		const base = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.26), stoneMat);
		base.position.set(x, PLINTH_H + 0.07, 2.7);
		const column = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, colH, 10), woodMat);
		column.position.set(x, PLINTH_H + 0.14 + colH / 2, 2.7);
		column.castShadow = true;
		const capital = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.26), woodMat);
		capital.position.set(x, PLINTH_H + 0.14 + colH + 0.05, 2.7);
		g.add(base, column, capital);
	}
	// ポーチ屋根
	if (def.roofStyle === "wide") {
		// 読み物館：ポーチの上に小さな切妻屋根（棟が幅方向）
		const mini = buildMiniGable(1.7, 2.3, 0.5, roofMat, wallMat);
		mini.rotation.y = Math.PI / 2;
		mini.position.set(0, PLINTH_H + 2.72, 2.35);
		g.add(mini);
	} else {
		// ほかの館：片流れの庇
		const awning = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.09, 1.5), roofMat);
		awning.position.set(0, PLINTH_H + 2.78, 2.35);
		awning.rotation.x = -0.16;
		awning.castShadow = true;
		g.add(awning);
	}
	return g;
}

// ---- 館の組み立て（外観＋室内） ----

export interface BuiltHall {
	group: THREE.Group;
	doorPivot: THREE.Group;
	cards: THREE.Object3D[];
}

/** 室内の展示カード（立てかける薄い板。表面にタイトルとバッジを描く） */
function buildDisplayCard(item: ParkItem, accent: string): THREE.Group {
	const g = new THREE.Group();
	const edgeMat = new THREE.MeshStandardMaterial({ color: "#efe6da", roughness: 0.85 });
	const faceMat = new THREE.MeshStandardMaterial({
		map: makeCardTexture(item, accent),
		roughness: 0.85,
	});
	const card = new THREE.Mesh(
		new THREE.BoxGeometry(0.5, 0.68, 0.04),
		[edgeMat, edgeMat, edgeMat, edgeMat, faceMat, edgeMat],
	);
	card.position.y = 0.34;
	card.castShadow = true;
	card.userData.url = item.url;
	card.userData.title = item.title;
	card.userData.kind = item.kind ?? "article";
	card.userData.itemId = item.id ?? item.slug ?? "";
	g.add(card);
	// 台座（カードが倒れないよう下に敷く板）
	const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.16), edgeMat);
	base.position.set(0, 0.02, -0.02);
	g.add(base);
	// 背面の支え
	const prop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.03), edgeMat);
	prop.position.set(0, 0.18, -0.09);
	prop.rotation.x = 0.35;
	g.add(prop);
	g.rotation.x = -0.06;
	return g;
}

/** 室内：床・天井・梁・絨毯・棚・机・展示カード・額・提灯 */
function buildInterior(
	def: HallDef,
	items: ParkItem[],
	woodMat: THREE.Material,
	woodDarkMat: THREE.Material,
	facadeTex: THREE.Texture,
): { group: THREE.Group; cards: THREE.Object3D[] } {
	const g = new THREE.Group();
	const cards: THREE.Object3D[] = [];

	// 床（板張り）
	const floor = new THREE.Mesh(
		new THREE.BoxGeometry(WALL_W - 0.6, 0.08, WALL_D - 0.6),
		new THREE.MeshStandardMaterial({ map: makeWoodTexture(), roughness: 0.85 }),
	);
	floor.position.y = PLINTH_H + 0.04;
	floor.receiveShadow = true;
	g.add(floor);
	// 天井
	const ceiling = new THREE.Mesh(
		new THREE.BoxGeometry(WALL_W - 0.6, 0.08, WALL_D - 0.6),
		woodMat,
	);
	ceiling.position.y = WALL_TOP - 0.29;
	g.add(ceiling);
	// 梁3本
	for (const z of [-1.0, 0, 1.0]) {
		const beam = new THREE.Mesh(new THREE.BoxGeometry(WALL_W - 0.6, 0.16, 0.16), woodDarkMat);
		beam.position.set(0, WALL_TOP - 0.4, z);
		g.add(beam);
	}
	// 絨毯
	const rug = new THREE.Mesh(
		new THREE.CircleGeometry(1.0, 28),
		new THREE.MeshStandardMaterial({ color: def.accent, roughness: 1 }),
	);
	rug.rotation.x = -Math.PI / 2;
	rug.position.set(0, PLINTH_H + 0.09, 0.3);
	rug.receiveShadow = true;
	g.add(rug);

	// 背面の棚（奥の壁）。おみせは商品数から段数を決める（8列、最低4段）。
	// 毎日1本増えるため、32枠が埋まる前に段を自動で足し、カードを少しずつ
	// 小さくして同じ壁に収める（33本目で5段・40枠、41本目で6段・48枠…）。
	// 最下段1.04m（カウンター上端1.03mの上）から最上段2.56mの間に等間隔。
	const shopRowCount = Math.max(4, Math.ceil(items.length / 8));
	const shopShelfYs =
		shopRowCount <= 4
			? [1.04, 1.52, 2.0, 2.48]
			: Array.from(
					{ length: shopRowCount },
					(_, r) => 1.04 + (r * (2.56 - 1.04)) / (shopRowCount - 1),
				);
	const shelfGeo = new THREE.BoxGeometry(3.4, 0.06, 0.42);
	const shelfYs = def.id === "shop" ? shopShelfYs : [1.35, 2.15];
	for (const y of shelfYs) {
		const shelf = new THREE.Mesh(shelfGeo, woodMat);
		shelf.position.set(0, y, -1.29);
		shelf.castShadow = true;
		shelf.receiveShadow = true;
		g.add(shelf);
	}

	// 額に入れた館の正面イラスト（左の壁）
	const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.8), woodDarkMat);
	frame.position.set(-1.86, 1.9, 0.3);
	g.add(frame);
	const picture = new THREE.Mesh(
		new THREE.PlaneGeometry(0.62, 0.85),
		new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.9 }),
	);
	picture.position.set(-1.82, 1.9, 0.3);
	picture.rotation.y = Math.PI / 2;
	g.add(picture);

	// 提灯（天井から吊るす）＋室内のあたたかい灯り
	const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), woodDarkMat);
	cord.position.set(0, 2.82, -0.3);
	g.add(cord);
	const lantern = new THREE.Mesh(
		new THREE.BoxGeometry(0.3, 0.35, 0.3),
		new THREE.MeshStandardMaterial({
			color: "#ffe3a1",
			emissive: "#ffca6a",
			emissiveIntensity: 1.4,
		}),
	);
	lantern.position.set(0, 2.5, -0.3);
	g.add(lantern);
	const roomLight = new THREE.PointLight(0xffd9a0, 14, 7, 2);
	roomLight.position.set(0, 2.4, -0.2);
	g.add(roomLight);

	// 館ごとの展示レイアウト
	if (def.id === "notes") {
		// 読み物館：12枚の記事カードを背面の棚2段に並べる（上段6枚＋下段6枚）。
		// 12本目の記事が増えたとき枠が11しかなく、12枚目のカードが置けなかった。
		const topXs = [-1.35, -0.81, -0.27, 0.27, 0.81, 1.35];
		const bottomXs = [-1.35, -0.81, -0.27, 0.27, 0.81, 1.35];
		const rows: Array<{ xs: number[]; shelfY: number }> = [
			{ xs: topXs, shelfY: 2.15 },
			{ xs: bottomXs, shelfY: 1.35 },
		];
		let i = 0;
		for (const row of rows) {
			for (const x of row.xs) {
				if (i >= items.length) break;
				const card = buildDisplayCard(items[i], def.accent);
				card.position.set(x, row.shelfY + 0.03, -1.28);
				g.add(card);
				cards.push(card);
				i++;
			}
		}
		// 読書机＋本の積み重ね（中央）
		const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.8), woodMat);
		tableTop.position.set(0, 0.78, 0.5);
		tableTop.castShadow = true;
		g.add(tableTop);
		for (const [x, z] of [
			[-0.7, 0.25],
			[0.7, 0.25],
			[-0.7, 0.75],
			[0.7, 0.75],
		] as Array<[number, number]>) {
			const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.08), woodDarkMat);
			leg.position.set(x, 0.6, z);
			g.add(leg);
		}
		const bookColors = ["#d96a7e", "#e8a94e", "#9b8cd6"];
		for (let b = 0; b < 3; b++) {
			const book = new THREE.Mesh(
				new THREE.BoxGeometry(0.5, 0.06, 0.35),
				new THREE.MeshStandardMaterial({ color: bookColors[b], roughness: 0.8 }),
			);
			book.position.set(0.1, 0.84 + b * 0.065, 0.45);
			book.rotation.y = (b - 1) * 0.15;
			book.castShadow = true;
			g.add(book);
		}
	} else if (def.id === "app") {
		// 遊び館：4つのゲームカードは背面の棚の下段に並べる。
		// 以前は中央の机（入館スポーンの後ろ側）に置いていたため、入った瞬間の
		// 視界に1枚も入らず、机の衝突判定＋部屋クランプで脇も通れなかった。
		// 読み物館と同じく、入ってすぐ目の前の棚に目線の高さで並べる。
		const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.85), woodMat);
		tableTop.position.set(0, 0.8, 0.3);
		tableTop.castShadow = true;
		g.add(tableTop);
		for (const [x, z] of [
			[-1.1, 0.0],
			[1.1, 0.0],
			[-1.1, 0.6],
			[1.1, 0.6],
		] as Array<[number, number]>) {
			const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.37, 0.08), woodDarkMat);
			leg.position.set(x, 0.6, z);
			g.add(leg);
		}
		// カードの間隔は少しだけ詰める（外側の端を ±1.10 → ±1.07 に）。
		// スポーンがドア際（z=1.3）に下がったことで縦幅（aspect 0.6）でも
		// 4枚が収まるが、外側のカードの端が画面端ぎりぎりになるため、
		// 間隔を 0.03m だけ詰めて余裕を確保する。カード同士の隙間は
		// 0.04〜0.05m 残るので、棚に並んだ本のように見分けはつく。
		const xs = [-0.82, -0.27, 0.27, 0.82];
		items.slice(0, 4).forEach((item, i) => {
			const card = buildDisplayCard(item, def.accent);
			card.position.set(xs[i], 1.38, -1.28);
			g.add(card);
			cards.push(card);
		});
		// 机の上にはおもちゃの飾り（カードが棚に移ったので机が寂しくならないように）
		const toyColors = ["#d96a7e", "#e8a94e", "#7fb069", "#9b8cd6"];
		for (let t = 0; t < 4; t++) {
			const toy = new THREE.Mesh(
				new THREE.SphereGeometry(0.14, 12, 10),
				new THREE.MeshStandardMaterial({ color: toyColors[t], roughness: 0.7 }),
			);
			toy.position.set(-0.9 + t * 0.6, 0.97, 0.3);
			toy.castShadow = true;
			g.add(toy);
		}
	} else if (def.id === "shop") {
		// おみせ：商品カードを背面の棚に並べる（8列、段数は商品数で自動）。
		// 32本までは従来通り4段・カード0.62倍。33本目からは5段に増え、
		// カードは段間隔に合わせて縮む（5段:間隔0.38m→0.47倍・高さ0.32m、
		// 最上段の上端2.56+0.03+0.32=2.91mで天井下端3.02mの下）。
		// 外側のカードの端は±1.555m以内で、棚（幅3.4m＝±1.7m）の内側。
		// 商品は新しい順（先頭が最新）で、最上段の左から並ぶ。
		const counter = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.6), woodMat);
		counter.position.set(0, 1.0, -1.15);
		counter.castShadow = true;
		g.add(counter);
		for (const [x, z] of [
			[-0.7, -1.0],
			[0.7, -1.0],
			[-0.7, -1.3],
			[0.7, -1.3],
		] as Array<[number, number]>) {
			const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.08), woodDarkMat);
			leg.position.set(x, 0.72, z);
			g.add(leg);
		}
		const shopXs = [-1.4, -1.0, -0.6, -0.2, 0.2, 0.6, 1.0, 1.4];
		const shopSpacing =
			shopShelfYs.length > 1 ? shopShelfYs[1] - shopShelfYs[0] : 0.48;
		const shopCardScale = Math.min(0.62, (shopSpacing - 0.06) / 0.68);
		const shopRows = [...shopShelfYs].reverse();
		let si = 0;
		for (const shelfY of shopRows) {
			for (const x of shopXs) {
				if (si >= items.length) break;
				const card = buildDisplayCard(items[si], def.accent);
				card.scale.setScalar(shopCardScale);
				card.position.set(x, shelfY + 0.03, -1.28);
				g.add(card);
				cards.push(card);
				si++;
			}
		}
	} else {
		// 奥の院：奥のカウンターに2つの連絡先カード
		const counter = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.6), woodMat);
		counter.position.set(0, 1.0, -1.15);
		counter.castShadow = true;
		g.add(counter);
		for (const [x, z] of [
			[-0.7, -1.0],
			[0.7, -1.0],
			[-0.7, -1.3],
			[0.7, -1.3],
		] as Array<[number, number]>) {
			const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.08), woodDarkMat);
			leg.position.set(x, 0.72, z);
			g.add(leg);
		}
		const xs = [-0.35, 0.35];
		items
			.filter((item) => item.kind !== "diet")
			.slice(0, 2)
			.forEach((item, i) => {
				const card = buildDisplayCard(item, def.accent);
				card.position.set(xs[i], 1.03, -1.15);
				g.add(card);
				cards.push(card);
			});
		// ダイエットアプリ：背面の棚の下段に1枚（連絡先カードとは別枠）
		const dietItem = items.find((item) => item.kind === "diet");
		if (dietItem) {
			const dietCard = buildDisplayCard(dietItem, def.accent);
			dietCard.position.set(0, 1.38, -1.28);
			g.add(dietCard);
			cards.push(dietCard);
		}
	}

	return { group: g, cards };
}

/** おみせの入口の案内板の表面（「おみせのごあんない」）。
 *  館内は棚とカウンターでいっぱいのため、入口の外に置く。 */
function makeInfoBoardTexture(accent: string): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 800;
	canvas.height = 600;
	const ctx = canvas.getContext("2d")!;
	ctx.fillStyle = "#fffdf6";
	ctx.beginPath();
	ctx.roundRect(8, 8, 784, 584, 34);
	ctx.fill();
	ctx.strokeStyle = accent;
	ctx.lineWidth = 10;
	ctx.beginPath();
	ctx.roundRect(15, 15, 770, 570, 28);
	ctx.stroke();
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = accent;
	ctx.font = "700 80px 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', sans-serif";
	ctx.fillText("おみせのごあんない", 400, 82);
	ctx.strokeStyle = accent;
	ctx.lineWidth = 4;
	ctx.beginPath();
	ctx.moveTo(112, 148);
	ctx.lineTo(688, 148);
	ctx.stroke();
	// 本文は太め・濃い色で、初期視点から19mでは読めない（板は近づいて
	// 読むもの）が、参道から5〜8m・板の前2mでは判読できる大きさにする。
	// タイトルは9文字×80px=720pxで両端40pxの余白つき。6行に収まるよう
	// 本文46px・行送り58px（verify-infoboard.mjs で測定する）。
	ctx.fillStyle = "#3a2420";
	ctx.font = "600 46px 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', sans-serif";
	ctx.textAlign = "left";
	const sentences = [
		"ママの毎日に、ちょっと楽になる道具を置いています😊",
		"どれも買い切り。買ったあとはずっと使えます。",
		"気になるカードの「BOOTHで買う」から、BOOTHのお店へどうぞ。",
	];
	let y = 198;
	for (const s of sentences) {
		for (const line of wrapText(ctx, s, 712)) {
			ctx.fillText(line, 44, y);
			y += 58;
		}
		y += 14;
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
}

function buildHall(def: HallDef, items: ParkItem[]): BuiltHall {
	const group = new THREE.Group();
	group.position.set(...def.position);
	group.rotation.y = def.rotationY;

	const wallMat = new THREE.MeshStandardMaterial({ color: def.wall, roughness: 0.9 });
	const roofMat = new THREE.MeshStandardMaterial({ color: def.roof, roughness: 0.85 });
	const woodMat = new THREE.MeshStandardMaterial({ color: "#8a6a4f", roughness: 0.9 });
	const woodDarkMat = new THREE.MeshStandardMaterial({ color: "#6b4f36", roughness: 0.9 });
	const creamMat = new THREE.MeshStandardMaterial({ color: "#fffdf6", roughness: 0.85 });
	const goldMat = new THREE.MeshStandardMaterial({ color: "#e8b94e", roughness: 0.5, metalness: 0.3 });
	const stoneMat = new THREE.MeshStandardMaterial({ color: "#cfc4b8", roughness: 1 });
	const doorMat = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.8 });
	const glassMat = new THREE.MeshStandardMaterial({
		color: "#ffe9a8",
		emissive: "#ffca6a",
		emissiveIntensity: 0.5,
		roughness: 0.3,
	});
	const facadeTex = loadFacadeTexture(def.facade);

	// 土台
	const plinth = new THREE.Mesh(new THREE.BoxGeometry(5, PLINTH_H, 4.2), woodMat);
	plinth.position.y = PLINTH_H / 2;
	plinth.castShadow = true;
	plinth.receiveShadow = true;
	group.add(plinth);

	// 前壁（ドアの開口あり。正面だけイラストのファサード）
	const doorOpening: Opening = {
		x0: (WALL_W - DOOR_W) / 2,
		x1: (WALL_W + DOOR_W) / 2,
		y0: 0,
		y1: DOOR_H,
	};
	const frontWall = buildWall(WALL_W, WALL_H, [doorOpening], def.facade, wallMat, WALL_T);
	frontWall.position.set(0, PLINTH_H, WALL_D / 2 - WALL_T / 2);
	group.add(frontWall);

	// 裏壁（窓の開口あり）
	const backOpening: Opening = { x0: 1.8, x1: 2.6, y0: 1.6, y1: 2.4 };
	const backWall = buildWall(WALL_W, WALL_H, [backOpening], null, wallMat, WALL_T);
	backWall.position.set(0, PLINTH_H, -(WALL_D / 2 - WALL_T / 2));
	backWall.rotation.y = Math.PI;
	group.add(backWall);
	const backWindow = buildWindowDressing(0.8, 0.8, creamMat, woodMat, glassMat);
	backWindow.position.set(0, PLINTH_H + 2.0, -(WALL_D / 2 - WALL_T / 2));
	backWindow.rotation.y = Math.PI;
	group.add(backWindow);

	// 側壁（左右とも窓の開口あり）
	const sideOpening: Opening = { x0: 1.35, x1: 2.25, y0: 1.1, y1: 2.2 };
	for (const side of [1, -1]) {
		const sideWall = buildWall(WALL_D, WALL_H, [sideOpening], null, wallMat, WALL_T);
		sideWall.position.set(side * (WALL_W / 2 - WALL_T / 2), PLINTH_H, 0);
		sideWall.rotation.y = (side * Math.PI) / 2;
		group.add(sideWall);
		const win = buildWindowDressing(0.9, 1.1, creamMat, woodMat, glassMat);
		win.position.set(side * (WALL_W / 2 - WALL_T / 2), PLINTH_H + 1.65, 0);
		win.rotation.y = (side * Math.PI) / 2;
		group.add(win);
	}

	// 切妻屋根
	group.add(buildGableRoof(def, wallMat, roofMat, woodMat, goldMat));
	// ポーチ（石段・柱・ポーチ屋根）
	group.add(buildPorch(def, stoneMat, woodMat, roofMat, wallMat));
	// ドア（開閉する）
	const { group: doorGroup, pivot } = buildDoor(def, woodMat, doorMat, goldMat);
	group.add(doorGroup);

	// 立てかんばん
	const sign = new THREE.Group();
	sign.position.set(def.signX, 0, def.signZ ?? 2.45);
	sign.rotation.y = def.signRot;
	const legGeo = new THREE.BoxGeometry(0.09, 0.5, 0.09);
	for (const x of [-1.1, 1.1]) {
		const leg = new THREE.Mesh(legGeo, woodMat);
		leg.position.set(x, 0.25, 0);
		leg.castShadow = true;
		sign.add(leg);
	}
	const signFaceMat = new THREE.MeshBasicMaterial({
		map: makeSignTexture(def.name, def.accent, def.signSub),
	});
	const board = new THREE.Mesh(
		new THREE.BoxGeometry(2.8, 1.575, 0.1),
		[creamMat, creamMat, creamMat, creamMat, signFaceMat, creamMat],
	);
	board.position.y = 1.24;
	board.castShadow = true;
	sign.add(board);
	group.add(sign);

	// おみせだけ：入口の案内板（立てかんばんの反対側）。館内は棚とカウンターで
	// いっぱいのため、入口の外に置く。
	// 注意：この板は初期視点から約19m先にあり、2.4x1.8mでも画面上では
	// 約75px幅にしか見えず、参道からでは読めない。板は近づいて読むもので、
	// 確実に読めるHTMLパネル（park-panels.tsのopenShopInfo）を入館直後に
	// 自動表示する（park:hall-entering）。板のタップでも同じパネルが開く
	// （handleClickのinfoBoard判定）。板の文字は 88px/46px・太字・濃色にし、
	// 板の前2m・参道から5〜8mでは判読できる（verify-infoboard.mjs で測定）。
	if (def.id === "shop") {
		const info = new THREE.Group();
		info.position.set(2.4, 0, 2.45);
		info.rotation.y = 0.3;
		// タップで案内パネルを開くための目印（handleClickが祖先をたどって拾う）
		info.userData.infoBoard = true;
		const infoLegGeo = new THREE.BoxGeometry(0.09, 0.9, 0.09);
		for (const x of [-1.0, 1.0]) {
			const leg = new THREE.Mesh(infoLegGeo, woodMat);
			leg.position.set(x, 0.45, 0);
			leg.castShadow = true;
			info.add(leg);
		}
		const infoFaceMat = new THREE.MeshBasicMaterial({
			map: makeInfoBoardTexture(def.accent),
		});
		const infoBoard = new THREE.Mesh(
			new THREE.BoxGeometry(2.4, 1.8, 0.08),
			[creamMat, creamMat, creamMat, creamMat, infoFaceMat, creamMat],
		);
		infoBoard.position.y = 1.4;
		infoBoard.castShadow = true;
		info.add(infoBoard);
		group.add(info);
	}

	// 室内
	const interior = buildInterior(def, items, woodMat, woodDarkMat, facadeTex);
	group.add(interior.group);

	group.traverse((obj) => {
		obj.userData.hall = def.id;
	});
	return { group, doorPivot: pivot, cards: interior.cards };
}

// ---- 公園のしつらえ ----

function buildTree(x: number, z: number, scale = 1): THREE.Group {
	const tree = new THREE.Group();
	tree.position.set(x, 0, z);
	tree.scale.setScalar(scale);
	const trunk = new THREE.Mesh(
		new THREE.CylinderGeometry(0.16, 0.22, 1.1, 8),
		new THREE.MeshStandardMaterial({ color: "#9a7b55", roughness: 1 }),
	);
	trunk.position.y = 0.55;
	trunk.castShadow = true;
	tree.add(trunk);
	const leafMat = new THREE.MeshStandardMaterial({ color: "#a8d5a2", roughness: 1 });
	const leafMat2 = new THREE.MeshStandardMaterial({ color: "#bfe3b4", roughness: 1 });
	const blobs: Array<[number, number, number, number, THREE.Material]> = [
		[0, 1.7, 0, 0.85, leafMat],
		[0.5, 1.35, 0.2, 0.55, leafMat2],
		[-0.5, 1.4, -0.15, 0.5, leafMat2],
	];
	for (const [bx, by, bz, r, mat] of blobs) {
		const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
		blob.position.set(bx, by, bz);
		blob.castShadow = true;
		tree.add(blob);
	}
	return tree;
}

function buildLantern(x: number, z: number): THREE.Group {
	const g = new THREE.Group();
	g.position.set(x, 0, z);
	const stone = new THREE.MeshStandardMaterial({ color: "#cfc4b8", roughness: 1 });
	const base = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.5), stone);
	base.position.y = 0.12;
	g.add(base);
	const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.7, 0.28), stone);
	pillar.position.y = 0.6;
	g.add(pillar);
	const light = new THREE.Mesh(
		new THREE.BoxGeometry(0.45, 0.4, 0.45),
		new THREE.MeshStandardMaterial({
			color: "#ffe3a1",
			emissive: "#ffca6a",
			emissiveIntensity: 1.1,
		}),
	);
	light.position.y = 1.15;
	g.add(light);
	const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.3, 4), stone);
	cap.position.y = 1.5;
	cap.rotation.y = Math.PI / 4;
	g.add(cap);
	return g;
}

function buildTorii(): THREE.Group {
	const g = new THREE.Group();
	const vermilion = new THREE.MeshStandardMaterial({ color: "#e07856", roughness: 0.8 });
	const dark = new THREE.MeshStandardMaterial({ color: "#5b4636", roughness: 0.9 });
	for (const x of [-1.5, 1.5]) {
		const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 3.4, 10), vermilion);
		pillar.position.set(x, 1.7, 0);
		pillar.castShadow = true;
		g.add(pillar);
	}
	const topBeam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 0.34), vermilion);
	topBeam.position.y = 3.5;
	topBeam.castShadow = true;
	g.add(topBeam);
	const secondBeam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.28), dark);
	secondBeam.position.y = 2.9;
	g.add(secondBeam);
	const plaque = new THREE.Mesh(
		new THREE.BoxGeometry(0.7, 0.9, 0.12),
		new THREE.MeshStandardMaterial({ color: "#fffdf6", roughness: 0.85 }),
	);
	plaque.position.set(0, 3.05, 0.2);
	g.add(plaque);
	g.position.set(0, 0, 7);
	return g;
}

// ---- 3Dパーク本体 ----

interface ParkData {
	games: ParkItem[];
	articles: ParkItem[];
	contacts: ParkItem[];
	products: ParkItem[];
}

function readParkData(): ParkData {
	const fallback: ParkData = { games: [], articles: [], contacts: [], products: [] };
	const el = document.getElementById("park-data");
	if (!el || !el.textContent) return fallback;
	try {
		const parsed = JSON.parse(el.textContent) as ParkData;
		return {
			games: Array.isArray(parsed.games) ? parsed.games : [],
			articles: Array.isArray(parsed.articles) ? parsed.articles : [],
			contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
			products: Array.isArray(parsed.products) ? parsed.products : [],
		};
	} catch {
		return fallback;
	}
}

type Mode = "orbit" | "walk" | "room";

export function initPark(): void {
	const mount = document.getElementById("park-3d");
	if (!mount) return;

	// WebGLが使えない場合は、3Dパークの代わりに本物の行き先（note・X）へ案内する。
	// 館のなかをHTMLで再現することはしない（張りぼてにしないため）。
	// dataset.fallback は、ページ側の表示ウォッチドッグが二重に案内を出さないための印。
	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ antialias: true });
	} catch {
		mount.dataset.fallback = "webgl";
		mount.innerHTML =
			'<p class="park-3d__fallback">3Dパークを表示できませんでした。このブラウザではWebGLが使えないため、ゲームは遊べません。記事はnoteで読めます。 <a href="https://note.com/joyous_hound3193" target="_blank" rel="noopener noreferrer">note「ママの情報発信」</a></p>';
		wireFallbackLinks();
		return;
	}
	// WebGLコンテキストを失ったときも、空の箱のままにせず案内を出す
	renderer.domElement.addEventListener("webglcontextlost", (e) => {
		e.preventDefault();
		mount.dataset.fallback = "webgl";
		mount.innerHTML =
			'<p class="park-3d__fallback">3Dパークの表示が中断されました。ページを再読み込みしてください。記事はnoteで読めます。 <a href="https://note.com/joyous_hound3193" target="_blank" rel="noopener noreferrer">note「ママの情報発信」</a></p>';
		wireFallbackLinks();
	});
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	// 描画バッファが一瞬空になるとマウントの背景色が見える。空の地平線の色に
	// しておき、ピンク一色のフラッシュに見えないようにする。
	renderer.setClearColor(0xfff3e6);
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;
	mount.appendChild(renderer.domElement);

	const scene = new THREE.Scene();
	scene.fog = new THREE.Fog(new THREE.Color("#ffeef0"), 40, 95);

	// 空のドーム（グラデーションのシェーダー。地平線は霧の色に溶ける）
	const sky = new THREE.Mesh(
		new THREE.SphereGeometry(70, 32, 16),
		new THREE.ShaderMaterial({
			side: THREE.BackSide,
			depthWrite: false,
			uniforms: {
				top: { value: new THREE.Color("#ffd6e6") },
				mid: { value: new THREE.Color("#fff3e6") },
				bot: { value: new THREE.Color("#ffeef0") },
			},
			vertexShader: `
				varying vec3 vP;
				void main() {
					vP = position;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}
			`,
			fragmentShader: `
				varying vec3 vP;
				uniform vec3 top;
				uniform vec3 mid;
				uniform vec3 bot;
				void main() {
					float h = normalize(vP).y;
					vec3 c = h > 0.12
						? mix(mid, top, smoothstep(0.12, 0.65, h))
						: mix(bot, mid, smoothstep(-0.08, 0.12, h));
					gl_FragColor = vec4(c, 1.0);
				}
			`,
		}),
	);
	scene.add(sky);

	const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 160);
	camera.position.copy(HOME_POS);

	const controls = new OrbitControls(camera, renderer.domElement);
	controls.target.copy(HOME_TARGET);
	controls.enableDamping = true;
	controls.dampingFactor = 0.08;
	controls.enablePan = false;
	controls.minDistance = 6;
	controls.maxDistance = 30;
	controls.maxPolarAngle = 1.45;
	controls.minPolarAngle = 0.35;

	// 光：太陽（影付き）＋半球光
	const hemi = new THREE.HemisphereLight(0xfff6ec, 0xd8c8b8, 1.0);
	scene.add(hemi);
	const sun = new THREE.DirectionalLight(0xffe7c2, 2.0);
	sun.position.set(14, 20, 10);
	sun.castShadow = true;
	sun.shadow.mapSize.set(2048, 2048);
	sun.shadow.camera.left = -18;
	sun.shadow.camera.right = 18;
	sun.shadow.camera.top = 18;
	sun.shadow.camera.bottom = -18;
	sun.shadow.camera.far = 60;
	sun.shadow.bias = -0.0004;
	sun.shadow.normalBias = 0.03;
	scene.add(sun);

	// 地面
	const ground = new THREE.Mesh(
		new THREE.CircleGeometry(32, 48),
		new THREE.MeshStandardMaterial({ color: "#cfe6bd", roughness: 1 }),
	);
	ground.rotation.x = -Math.PI / 2;
	ground.receiveShadow = true;
	scene.add(ground);

	// 参道
	const path = new THREE.Mesh(
		new THREE.PlaneGeometry(3.2, 21),
		new THREE.MeshStandardMaterial({ color: "#f7e8d0", roughness: 1 }),
	);
	path.rotation.x = -Math.PI / 2;
	path.position.set(0, 0.02, 0.5);
	path.receiveShadow = true;
	scene.add(path);
	// 飛び石
	const stoneMat = new THREE.MeshStandardMaterial({ color: "#e8dcc8", roughness: 1 });
	for (let i = 0; i < 7; i++) {
		const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.1, 12), stoneMat);
		stone.position.set(i % 2 === 0 ? -0.35 : 0.35, 0.06, 8.5 - i * 2.6);
		stone.receiveShadow = true;
		scene.add(stone);
	}

	scene.add(buildTorii());

	// 4つの館（室内・ドア・展示カード付き）
	const data = readParkData();
	const built = new Map<HallId, BuiltHall>();
	for (const def of HALLS) {
		const raw =
			def.id === "app"
				? data.games
				: def.id === "notes"
					? data.articles
					: def.id === "shop"
						? data.products
						: data.contacts;
		const kind =
			def.id === "app"
				? "game"
				: def.id === "notes"
					? "article"
					: def.id === "shop"
						? "product"
						: "contact";
		const items: ParkItem[] = raw.map((item) => ({
			...item,
			kind: item.kind ?? kind,
			// 記事は park-data に slug しか無い。id が無ければ slug を識別子にする
			// （無いと itemId が空になり、記事カードのクリックが無反応になる）。
			id: item.id ?? item.slug,
		}));
		const hall = buildHall(def, items);
		built.set(def.id, hall);
		scene.add(hall.group);
	}

	// 木・灯籠・お花
	// 右手の2本はおみせ（[6.5, 0, 0]）の脇に寄りすぎるため少し外へずらす。
	for (const [x, z, s] of [
		[-11, -4, 1.1],
		[-12, 2, 0.9],
		[12.5, -4.5, 1],
		[13.5, 3.5, 1.2],
		[-9, -12, 1],
		[9.5, -12.5, 0.9],
		[4.5, -13, 1.1],
		[-4.5, -13.5, 1],
	] as Array<[number, number, number]>) {
		scene.add(buildTree(x, z, s));
	}
	for (const [x, z] of [
		[-2.2, 4],
		[2.2, 4],
		[-2.2, -2],
		[2.2, -2],
	] as Array<[number, number]>) {
		scene.add(buildLantern(x, z));
	}
	const flowerColors = ["#f7a8b8", "#ffd98a", "#ffffff", "#e8a94e"];
	const flowerGeo = new THREE.SphereGeometry(0.14, 8, 8);
	for (let i = 0; i < 36; i++) {
		const angle = Math.random() * Math.PI * 2;
		const radius = 6 + Math.random() * 14;
		const x = Math.cos(angle) * radius;
		const z = Math.sin(angle) * radius - 3;
		if (Math.abs(x) < 2.6 && z > -9 && z < 11) continue; // 参道はあける
		const flower = new THREE.Mesh(
			flowerGeo,
			new THREE.MeshStandardMaterial({
				color: flowerColors[i % flowerColors.length],
				roughness: 0.8,
			}),
		);
		flower.position.set(x, 0.12, z);
		flower.scale.y = 0.6;
		scene.add(flower);
	}

	// 太陽と雲
	const sunBall = new THREE.Mesh(
		new THREE.SphereGeometry(1.6, 20, 20),
		new THREE.MeshBasicMaterial({ color: "#ffe9a8" }),
	);
	sunBall.position.set(-16, 14, -22);
	scene.add(sunBall);
	const clouds: THREE.Group[] = [];
	const cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 });
	for (const [x, y, z] of [
		[-10, 12, -14],
		[6, 13.5, -18],
		[14, 11, -8],
		[-4, 14, -20],
	] as Array<[number, number, number]>) {
		const cloud = new THREE.Group();
		for (const [ox, oy, oz, r] of [
			[0, 0, 0, 1.4],
			[1.4, -0.2, 0.3, 1],
			[-1.3, -0.15, -0.2, 0.9],
		] as Array<[number, number, number, number]>) {
			const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), cloudMat);
			puff.position.set(ox, oy, oz);
			cloud.add(puff);
		}
		cloud.position.set(x, y, z);
		clouds.push(cloud);
		scene.add(cloud);
	}

	// サイズ調整
	const mountEl: HTMLElement = mount;
	function resize() {
		const w = mountEl.clientWidth || 1;
		const h = mountEl.clientHeight || 1;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.fov = fovForAspect(camera.aspect);
		camera.updateProjectionMatrix();
	}
	resize();
	const ro = new ResizeObserver(resize);
	ro.observe(mountEl);

	// ---- 状態と移動 ----

	let mode: Mode = "orbit";
	/** 歩行（入館・退館）の最中に押された入館ボタン。歩行が終わって orbit に
	    戻ったところで入館する（捨てない）。 */
	let pendingHall: HallId | null = null;
	let currentBuilt: BuiltHall | null = null;
	let currentDef: HallDef | null = null;
	let doorTarget = 0; // ドアの開き具合（0=閉、1.75=開）
	let yaw = 0;
	let pitch = 0;
	const keys = new Set<string>();
	const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

	// 館内パネル（park-panels.ts）が開いているあいだは、WASD・矢印キーでの
	// 移動と Escape での退館を止める。パネル側が Escape を先に受け取って閉じる。
	let panelOpen = false;
	window.addEventListener("park:panel-opened", () => {
		panelOpen = true;
		keys.clear();
	});
	window.addEventListener("park:panel-closed", () => {
		panelOpen = false;
	});

	// 現在いる館（ディープリンクのパネル開示が読む。入館・退館で更新する）
	function setCurrentHall(id: HallId | null) {
		(window as unknown as { __parkHall?: HallId | null }).__parkHall = id;
	}
	function dispatchHallEvent(name: "park:hall-entering" | "park:hall-entered" | "park:hall-exited", id: HallId) {
		window.dispatchEvent(new CustomEvent(name, { detail: { id } }));
	}

	const hint = document.getElementById("park-3d-hint");
	const hud = document.getElementById("park-room-hud");
	const hudLabel = document.getElementById("park-room-hud-label");

	function setHint(text: string) {
		if (hint) hint.textContent = text;
	}
	function showRoomHud(def: HallDef) {
		if (hud) hud.hidden = false;
		if (hudLabel) hudLabel.textContent = `${def.name}の中`;
	}
	function hideRoomHud() {
		if (hud) hud.hidden = true;
	}

	/** 連続する重なった点を除く（CatmullRomがNaNにならないように） */
	function dedupePoints(pts: THREE.Vector3[]): THREE.Vector3[] {
		const out: THREE.Vector3[] = [];
		for (const p of pts) {
			if (out.length === 0 || out[out.length - 1].distanceTo(p) > 0.05) out.push(p.clone());
		}
		return out;
	}

	interface WalkAnim {
		posCurve: THREE.CatmullRomCurve3;
		lookCurve: THREE.CatmullRomCurve3;
		t: number;
		duration: number;
		onDone: () => void;
		doorOpen: boolean;
	}
	let walk: WalkAnim | null = null;

	function startWalk(
		posPts: THREE.Vector3[],
		lookPts: THREE.Vector3[],
		duration: number,
		onDone: () => void,
		doorOpen: boolean,
	) {
		mode = "walk";
		controls.enabled = false;
		walk = {
			posCurve: new THREE.CatmullRomCurve3(dedupePoints(posPts), false, "centripetal"),
			lookCurve: new THREE.CatmullRomCurve3(dedupePoints(lookPts), false, "centripetal"),
			t: 0,
			duration,
			onDone,
			doorOpen,
		};
	}

	function applyRoomRotation() {
		camera.rotation.order = "YXZ";
		camera.rotation.set(pitch, yaw, 0);
	}

	/** 室内にテレポート（prefers-reduced-motion のとき） */
	function teleportIntoRoom(id: HallId) {
		const def = HALLS.find((h) => h.id === id)!;
		const hall = built.get(id)!;
		const inside = new THREE.Vector3(...def.position)
			.addScaledVector(hallForward(def), INSIDE_OFFSET)
			.setY(EYE_Y);
		camera.position.copy(inside);
		yaw = def.rotationY;
		pitch = 0;
		applyRoomRotation();
		mode = "room";
		currentBuilt = hall;
		currentDef = def;
		doorTarget = 1.75;
		document.body.style.overflow = "hidden";
		showRoomHud(def);
		setHint("ドラッグで見まわす ・ WASDで歩く ・ カードをタップで開く ・ ドアで出る");
		setCurrentHall(id);
		// 入館の合図は歩行の完了を待たない：おみせのごあんないパネルは
		// 入った直後に開く（park:hall-entered は歩行の完了＝最大4.5秒後
		// まで遅れるため、2026-12-03のライブ確認ではスクロールした頃に
		// ようやく表示されるように見えた）。
		dispatchHallEvent("park:hall-entering", id);
		dispatchHallEvent("park:hall-entered", id);
		if (history.replaceState) history.replaceState(null, "", `#hall-${id}`);
	}

	/** 歩行中に受けた入館要求を実行する（退館の歩行が終わり orbit に戻ったとき）。
	    キューに残っているのは最後に押された1館だけ。 */
	function flushPendingHall() {
		if (!pendingHall) return;
		const next = pendingHall;
		pendingHall = null;
		enterHall(next);
	}

	function enterHall(id: HallId) {
		// 歩行（入館・退館）の最中のクリックは捨てずに覚えておく。
		// 1回目のクリックが無反応に見えた不具合の原因：歩行中は mode が
		// "walk" で enterHall が早期 return していた。歩行が終わって
		// orbit に戻ったところで入館する。
		if (mode === "walk") {
			pendingHall = id;
			const queued = HALLS.find((h) => h.id === id)!;
			setHint(`「${queued.name}」に入ります…`);
			return;
		}
		if (mode !== "orbit") return;
		const def = HALLS.find((h) => h.id === id)!;
		const hall = built.get(id)!;
		if (reduceMotion) {
			teleportIntoRoom(id);
			return;
		}
		doorTarget = 0;
		const posPts = enterWaypoints(def, camera.position.clone());
		const lookPts = posPts.slice(1).map((p) => p.clone());
		const backWall = new THREE.Vector3(...def.position)
			.addScaledVector(hallForward(def), -1.4)
			.setY(1.5);
		lookPts.push(backWall);
		const length = new THREE.CatmullRomCurve3(posPts).getLength();
		const duration = THREE.MathUtils.clamp(length / 2.4, 2.2, 4.5);
		currentBuilt = hall;
		currentDef = def;
		document.body.style.overflow = "hidden";
		showRoomHud(def);
		setHint("館に入っています…");
		if (history.replaceState) history.replaceState(null, "", `#hall-${id}`);
		// 入館の合図は歩行の完了を待たない：おみせのごあんないパネルは
		// 入った直後に開く（park:hall-entered は歩行の完了＝最大4.5秒後
		// まで遅れるため、2026-12-03のライブ確認ではスクロールした頃に
		// ようやく表示されるように見えた）。
		dispatchHallEvent("park:hall-entering", id);
		startWalk(
			posPts,
			lookPts,
			duration,
			() => {
				// 館に入ったので、歩行中に受けた他の館への入館要求は破棄する
				// （館の中から別の館へは直接入れない）。
				pendingHall = null;
				mode = "room";
				yaw = def.rotationY;
				pitch = 0;
				applyRoomRotation();
				doorTarget = 1.75;
				setHint("ドラッグで見まわす ・ WASDで歩く ・ カードをタップで開く ・ ドアで出る");
				setCurrentHall(def.id);
				dispatchHallEvent("park:hall-entered", def.id);
			},
			true,
		);
	}

	/** パークの初期視点（HOME_POS / HOME_TARGET）へカメラと OrbitControls を
	    完全に戻す。歩行だけでは不十分：ドラッグの慣性（OrbitControls 内部の
	    _sphericalDelta）は update() が止まる歩行中・室内では減衰せず、退館後に
	    残りが適用されてカメラが初期視点から振れてしまう。ダンピングを切った
	    update() は残りのデルタを一度に適用してゼロにするため、先にそれで排水
	    してから初期視点を設定し直す。すべて同期的に行うので、途中の回転が
	    描画されることはない。 */
	function resetOrbitToHome() {
		controls.enableDamping = false;
		controls.update();
		controls.enableDamping = true;
		camera.position.copy(HOME_POS);
		controls.target.copy(HOME_TARGET);
		controls.update();
	}

	function exitHall() {
		if (mode === "walk") return;
		if (mode === "room" && currentDef) {
			const def = currentDef;
			hideRoomHud();
			document.body.style.overflow = "";
			if (history.replaceState) {
				history.replaceState(null, "", window.location.pathname);
			}
			if (reduceMotion) {
				controls.enabled = true;
				mode = "orbit";
				resetOrbitToHome();
				currentBuilt = null;
				currentDef = null;
				doorTarget = 0;
				setHint("ドラッグで見まわす ・ WASDで歩く ・ 館をタップ／クリックではいる");
				setCurrentHall(null);
				dispatchHallEvent("park:hall-exited", def.id);
				flushPendingHall();
				return;
			}
			// すでにドア際まで歩いているときは「室内」への後戻りポイントを省く
			const waypoints = exitWaypoints(def);
			const localZ = camera.position
				.clone()
				.sub(new THREE.Vector3(...def.position))
				.dot(hallForward(def));
			const posPts = [camera.position.clone(), ...(localZ > 0.5 ? waypoints.slice(1) : waypoints)];
			const lookPts = posPts.slice(1).map((p) => p.clone());
			lookPts.push(HOME_TARGET.clone());
			const length = new THREE.CatmullRomCurve3(posPts).getLength();
			const duration = THREE.MathUtils.clamp(length / 2.4, 2.2, 4.0);
			startWalk(
				posPts,
				lookPts,
				duration,
				() => {
					mode = "orbit";
					controls.enabled = true;
					resetOrbitToHome();
					currentBuilt = null;
					currentDef = null;
					setHint("ドラッグで見まわす ・ WASDで歩く ・ 館をタップ／クリックではいる");
					setCurrentHall(null);
					dispatchHallEvent("park:hall-exited", def.id);
					flushPendingHall();
				},
				false,
			);
		}
	}

	function onExitButton() {
		if (mode === "room") exitHall();
	}

	// ---- 入力（クリック・ホバー・キー） ----

	const raycaster = new THREE.Raycaster();
	const pointer = new THREE.Vector2();
	let downX = 0;
	let downY = 0;
	let dragging = false;
	let lastX = 0;
	let lastY = 0;

	function findAncestorData(obj: THREE.Object3D, key: string): unknown {
		let o: THREE.Object3D | null = obj;
		while (o) {
			if (o.userData[key] !== undefined) return o.userData[key];
			o = o.parent;
		}
		return undefined;
	}

	function handleClick(e: PointerEvent) {
		const rect = renderer.domElement.getBoundingClientRect();
		pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
		pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(pointer, camera);
		if (mode === "orbit") {
			const hits = raycaster.intersectObjects(scene.children, true);
			// 当たり判定は祖先までたどる（建物のどの面・看板・ドアを
			// タップしても入館できるように。子メッシュ自体に hall が
			// なくても拾う）。
			// ただしおみせの案内板は例外：読むための板なので、入館より
			// 案内パネル（park:open-shop-info）を優先する。
			for (const h of hits) {
				if (findAncestorData(h.object, "infoBoard")) {
					window.dispatchEvent(new CustomEvent("park:open-shop-info"));
					return;
				}
				const v = findAncestorData(h.object, "hall");
				if (typeof v === "string") {
					enterHall(v as HallId);
					return;
				}
			}
		} else if (mode === "room" && currentBuilt) {
			const cardHits = raycaster.intersectObjects(currentBuilt.cards, true);
			if (cardHits.length > 0) {
				// カードは別ページへ行かず、館内パネルを開く。
				// パネル側（park-panels.ts）が CustomEvent を受け取って開く。
				const kind = findAncestorData(cardHits[0].object, "kind") as string | undefined;
				const itemId = findAncestorData(cardHits[0].object, "itemId") as
					| string
					| undefined;
				if (kind === "game" && itemId) {
					window.dispatchEvent(
						new CustomEvent("park:open-game", { detail: { id: itemId } }),
					);
				} else if (kind === "article" && itemId) {
					window.dispatchEvent(
						new CustomEvent("park:open-article", { detail: { slug: itemId } }),
					);
				} else if (kind === "contact" && itemId) {
					window.dispatchEvent(
						new CustomEvent("park:open-contact", { detail: { id: itemId } }),
					);
				} else if (kind === "diet" && itemId) {
					window.dispatchEvent(
						new CustomEvent("park:open-diet", { detail: { id: itemId } }),
					);
				} else if (kind === "product" && itemId) {
					window.dispatchEvent(
						new CustomEvent("park:open-product", { detail: { id: itemId } }),
					);
				}
				return;
			}
			const doorHits = raycaster.intersectObjects(currentBuilt.doorPivot.children, true);
			if (doorHits.length > 0) {
				exitHall();
			}
		}
	}

	function handleHover(e: PointerEvent) {
		if (mode === "walk") return;
		const rect = renderer.domElement.getBoundingClientRect();
		pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
		pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(pointer, camera);
		if (mode === "orbit") {
			const hits = raycaster.intersectObjects(scene.children, true);
			let hall: HallId | undefined;
			let onInfoBoard = false;
			for (const h of hits) {
				if (findAncestorData(h.object, "infoBoard")) {
					onInfoBoard = true;
					break;
				}
				const v = findAncestorData(h.object, "hall");
				if (typeof v === "string") {
					hall = v as HallId;
					break;
				}
			}
			renderer.domElement.style.cursor = hall || onInfoBoard ? "pointer" : "grab";
			if (onInfoBoard) {
				setHint("「おみせのごあんない」— クリックで読む");
			} else if (hall) {
				const def = HALLS.find((h) => h.id === hall)!;
				setHint(`「${def.name}」— タップ／クリックではいる`);
			} else {
				setHint("ドラッグで見まわす ・ WASDで歩く ・ 館をタップ／クリックではいる");
			}
		} else if (mode === "room" && currentBuilt) {
			const cardHits = raycaster.intersectObjects(currentBuilt.cards, true);
			const doorHits = raycaster.intersectObjects(currentBuilt.doorPivot.children, true);
			if (cardHits.length > 0) {
				const title = findAncestorData(cardHits[0].object, "title") as string | undefined;
				renderer.domElement.style.cursor = "pointer";
				setHint(title ? `「${title}」— クリックで開く` : "クリックで開く");
			} else if (doorHits.length > 0) {
				renderer.domElement.style.cursor = "pointer";
				setHint("ドア — クリックでパークに戻る");
			} else {
				renderer.domElement.style.cursor = "grab";
				setHint("ドラッグで見まわす ・ WASDで歩く ・ カードをタップで開く ・ ドアで出る");
			}
		}
	}

	renderer.domElement.addEventListener("pointerdown", (e) => {
		downX = e.clientX;
		downY = e.clientY;
		lastX = e.clientX;
		lastY = e.clientY;
		dragging = true;
	});
	renderer.domElement.addEventListener("pointermove", (e) => {
		if (dragging && mode === "room") {
			yaw -= (e.clientX - lastX) * 0.005;
			pitch -= (e.clientY - lastY) * 0.005;
			pitch = THREE.MathUtils.clamp(pitch, -1.2, 1.2);
			lastX = e.clientX;
			lastY = e.clientY;
			applyRoomRotation();
			return;
		}
		if (!dragging) handleHover(e);
	});
	window.addEventListener("pointerup", (e) => {
		const wasDragging = dragging;
		dragging = false;
		// 指でのタップはマウスよりぶれやすい。しきい値が狭いとタップが
		// ドラッグと誤認されて入館できないため、タッチでは広げる。
		const tapThreshold = e.pointerType === "touch" ? 14 : 6;
		if (wasDragging && Math.hypot(e.clientX - downX, e.clientY - downY) <= tapThreshold) {
			handleClick(e);
		}
	});

	// 入館ボタン・退館ボタン・一覧ボタン
	for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-enter-hall]")) {
		btn.addEventListener("click", () => {
			const id = btn.dataset.enterHall as HallId;
			enterHall(id);
			document.getElementById("park-3d")?.scrollIntoView({ behavior: "smooth", block: "center" });
		});
	}
	for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-exit-hall]")) {
		btn.addEventListener("click", onExitButton);
	}
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && mode === "room" && !panelOpen) onExitButton();
		if (panelOpen) return;
		if (
			["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) &&
			(mode === "orbit" || mode === "room")
		) {
			e.preventDefault();
		}
		keys.add(e.code);
	});
	document.addEventListener("keyup", (e) => keys.delete(e.code));

	// ハッシュで直接入館（/#hall-app など、旧 #articles は読み物館）。
	// クエリでも入館できる（/?hall=app&game=kuma-sagashi など）。
	// game/article だけの場合は、館を推測して入る（game→遊び館、article→読み物館）。
	const params = new URLSearchParams(window.location.search);
	const paramHall = params.get("hall");
	const paramGame = params.get("game");
	const paramArticle = params.get("article");
	const hash = window.location.hash.replace("#", "");
	const hashMap: Record<string, HallId> = {
		"hall-app": "app",
		"hall-notes": "notes",
		"hall-contact": "contact",
		"hall-shop": "shop",
		articles: "notes",
		app: "app",
	};
	const hallByParam: Record<string, HallId> = {
		app: "app",
		notes: "notes",
		contact: "contact",
		shop: "shop",
	};
	const directHall =
		(paramHall && hallByParam[paramHall]) ||
		hashMap[hash] ||
		(paramGame ? "app" : paramArticle ? "notes" : params.get("product") ? "shop" : undefined);
	if (directHall) {
		enterHall(directHall);
	}

	// ---- 描画ループ ----

	let lastNow = performance.now();
	function animate() {
		requestAnimationFrame(animate);
		const now = performance.now();
		const dt = Math.min((now - lastNow) / 1000, 0.05);
		lastNow = now;
		const elapsed = now / 1000;

		// 歩行アニメーション
		if (walk) {
			walk.t += dt;
			const u = Math.min(walk.t / walk.duration, 1);
			const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
			camera.position.copy(walk.posCurve.getPointAt(eased));
			camera.lookAt(walk.lookCurve.getPointAt(eased));
			if (walk.doorOpen && u > 0.55) doorTarget = 1.75;
			if (!walk.doorOpen && u > 0.45) doorTarget = 0;
			if (u >= 1) {
				const done = walk.onDone;
				walk = null;
				done();
			}
		}

		// WASD・矢印キーでの移動
		if (mode === "orbit") {
			const speed = 5 * dt;
			const fwd = new THREE.Vector3();
			camera.getWorldDirection(fwd);
			fwd.y = 0;
			fwd.normalize();
			const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
			const move = new THREE.Vector3();
			if (keys.has("KeyW") || keys.has("ArrowUp")) move.add(fwd);
			if (keys.has("KeyS") || keys.has("ArrowDown")) move.sub(fwd);
			if (keys.has("KeyD") || keys.has("ArrowRight")) move.add(right);
			if (keys.has("KeyA") || keys.has("ArrowLeft")) move.sub(right);
			if (move.lengthSq() > 0) {
				move.normalize().multiplyScalar(speed);
				camera.position.add(move);
				controls.target.add(move);
				const t = controls.target;
				const r = Math.hypot(t.x, t.z);
				if (r > 17) {
					const k = 17 / r;
					t.x *= k;
					t.z *= k;
				}
			}
			controls.update();
		} else if (mode === "room" && currentBuilt) {
			// 館内パネルが開いているあいだは、WASD・矢印キーでの移動を止める
			if (!panelOpen) {
				const speed = 2.2 * dt;
				const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
				const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
				const move = new THREE.Vector3();
				if (keys.has("KeyW") || keys.has("ArrowUp")) move.add(fwd);
				if (keys.has("KeyS") || keys.has("ArrowDown")) move.sub(fwd);
				if (keys.has("KeyD") || keys.has("ArrowRight")) move.add(right);
				if (keys.has("KeyA") || keys.has("ArrowLeft")) move.sub(right);
				if (move.lengthSq() > 0) {
					move.normalize().multiplyScalar(speed);
					camera.position.add(move);
					camera.position.copy(clampRoomPosition(currentBuilt.group, camera.position));
					// 家具（テーブル・カウンター）にめり込まない
					const local = currentBuilt.group.worldToLocal(camera.position.clone());
					if (currentDef) collideObstacles(local, ROOM_OBSTACLES[currentDef.id]);
					camera.position.copy(currentBuilt.group.localToWorld(local));
					// ドアまで歩いたら外に出る
					if (local.z > 1.38 && Math.abs(local.x) < 0.7) exitHall();
				}
			}
			applyRoomRotation();
		}

		// ドアの開閉
		if (currentBuilt) {
			const pivot = currentBuilt.doorPivot;
			pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, doorTarget, 6, dt);
		}

		// 雲の流れと太陽のゆらぎ
		for (let i = 0; i < clouds.length; i++) {
			clouds[i].position.x += dt * (0.15 + i * 0.05);
			if (clouds[i].position.x > 26) clouds[i].position.x = -26;
		}
		sunBall.position.y = 14 + Math.sin(elapsed * 0.4) * 0.25;

		renderer.render(scene, camera);
	}
	animate();
}

/** WebGLが使えないとき：入館ボタンは3Dの代わりの案内（#park-3d の表示）へ誘導する。
    ゲームはWebGLなしでは遊べないため、/app への行き先は作らない。
    記事は note、連絡は X へ。館のなかをHTMLで再現することはしない（張りぼてにしないため）。 */
function wireFallbackLinks() {
	for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-enter-hall]")) {
		btn.addEventListener("click", () => {
			document.getElementById("park-3d")?.scrollIntoView({ behavior: "smooth", block: "center" });
		});
	}
}
