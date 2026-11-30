import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export type HallId = "app" | "notes" | "contact";

interface HallDef {
	id: HallId;
	name: string;
	en: string;
	wall: string;
	roof: string;
	accent: string;
	/** 館の正面イラスト（public/assets/park の JPG） */
	facade: string;
	position: [number, number, number];
	rotationY: number;
	/** 立てかんばんの横位置（+で館の右側、-で左側。外側の館は内側＝参道側に立てる） */
	signX: number;
	/** 立てかんばんの向き */
	signRot: number;
}

const HALLS: HallDef[] = [
	{
		id: "app",
		name: "アプリ館",
		en: "PLAY",
		wall: "#f7c6d3",
		roof: "#d96a7e",
		accent: "#c7526a",
		facade: "/assets/park/hall-app.jpg",
		position: [-6.4, 0, -7],
		rotationY: 0.38,
		signX: 2.4,
		signRot: -0.3,
	},
	{
		id: "notes",
		name: "読み物館",
		en: "NOTES",
		wall: "#fdeec9",
		roof: "#e8a94e",
		accent: "#b97f2a",
		facade: "/assets/park/hall-notes.jpg",
		position: [0, 0, -10.5],
		rotationY: 0,
		signX: 2.4,
		signRot: -0.3,
	},
	{
		id: "contact",
		name: "奥の院",
		en: "CONTACT",
		wall: "#ddd3f0",
		roof: "#9b8cd6",
		accent: "#6f5bb5",
		facade: "/assets/park/hall-contact.jpg",
		position: [6.4, 0, -7],
		rotationY: -0.38,
		signX: -2.4,
		signRot: 0.3,
	},
];

const HOME_POS = new THREE.Vector3(0, 8, 20);
const HOME_TARGET = new THREE.Vector3(0, 2, -5);

/** 画面が細いほど視野を広げ、どの幅でも3館と看板が画角に入るようにする */
function fovForAspect(aspect: number): number {
	if (aspect >= 1.6) return 55;
	if (aspect >= 1.2) return 58;
	if (aspect >= 0.9) return 64;
	if (aspect >= 0.7) return 70;
	return 76;
}

/** 館の正面イラスト（public/assets/park の JPG）を読み込む */
const textureLoader = new THREE.TextureLoader();

function loadFacadeTexture(url: string): THREE.Texture {
	const tex = textureLoader.load(url);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.anisotropy = 4;
	return tex;
}

/** 立てかんばん用のテクスチャ（館名と英語ラベルを描く。板 1.9×1.07 と同じ比率 512×288） */
function makeSignTexture(nameJa: string, nameEn: string, accent: string): THREE.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 512;
	canvas.height = 288;
	const ctx = canvas.getContext("2d")!;
	// 背景
	ctx.fillStyle = "#fffdf6";
	ctx.beginPath();
	ctx.roundRect(6, 6, 500, 276, 28);
	ctx.fill();
	// 枠
	ctx.strokeStyle = accent;
	ctx.lineWidth = 10;
	ctx.beginPath();
	ctx.roundRect(16, 16, 480, 256, 20);
	ctx.stroke();
	// 館名
	ctx.fillStyle = "#4a3230";
	ctx.font = "700 82px 'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', sans-serif";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(nameJa, 256, 118);
	// 英語ラベル
	ctx.fillStyle = accent;
	ctx.font = "700 38px 'JetBrains Mono', monospace";
	ctx.fillText(nameEn.split("").join(" "), 256, 208);
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.anisotropy = 4;
	return texture;
}

function buildHall(def: HallDef): THREE.Group {
	const group = new THREE.Group();
	group.position.set(...def.position);
	group.rotation.y = def.rotationY;

	const wallMat = new THREE.MeshStandardMaterial({ color: def.wall, roughness: 0.9 });
	const roofMat = new THREE.MeshStandardMaterial({ color: def.roof, roughness: 0.85 });
	const woodMat = new THREE.MeshStandardMaterial({ color: "#8a6a4f", roughness: 0.9 });
	const creamMat = new THREE.MeshStandardMaterial({ color: "#fffdf6", roughness: 0.85 });

	// 土台
	const plinth = new THREE.Mesh(new THREE.BoxGeometry(5, 0.35, 4.2), woodMat);
	plinth.position.y = 0.18;
	plinth.castShadow = true;
	plinth.receiveShadow = true;
	group.add(plinth);

	// 壁（正面だけイラストのファサード。壁 4.4×3.0 と画像 1920×1280 の比率はほぼ同じなので伸びない。
	// ドアや窓はイラストの中に描かれているので、3Dのドア・窓は付けない）
	const facadeMat = new THREE.MeshStandardMaterial({
		map: loadFacadeTexture(def.facade),
		roughness: 0.9,
	});
	const walls = new THREE.Mesh(
		new THREE.BoxGeometry(4.4, 3, 3.6),
		[wallMat, wallMat, wallMat, wallMat, facadeMat, wallMat],
	);
	walls.position.y = 1.85;
	walls.castShadow = true;
	walls.receiveShadow = true;
	group.add(walls);

	// 屋根（四角すい・低め。イラストにも屋根が描かれているので、3Dの屋根は控えめに）
	const roof = new THREE.Mesh(new THREE.ConeGeometry(3.9, 1.3, 4), roofMat);
	roof.position.y = 4.0;
	roof.rotation.y = Math.PI / 4;
	roof.castShadow = true;
	group.add(roof);

	// 立てかんばん（参道側に置く。イラストの正面を隠さないよう、壁の前ではなく横に立てる。
	// 外側の館は signX が負＝内側（参道側）なので、初期視点でも画角から外れない）
	const sign = new THREE.Group();
	sign.position.set(def.signX, 0, 2.45);
	sign.rotation.y = def.signRot;
	const legGeo = new THREE.BoxGeometry(0.09, 0.5, 0.09);
	for (const x of [-0.7, 0.7]) {
		const leg = new THREE.Mesh(legGeo, woodMat);
		leg.position.set(x, 0.25, 0);
		leg.castShadow = true;
		sign.add(leg);
	}
	const signFaceMat = new THREE.MeshBasicMaterial({
		map: makeSignTexture(def.name, def.en, def.accent),
	});
	const board = new THREE.Mesh(
		new THREE.BoxGeometry(1.9, 1.07, 0.1),
		[creamMat, creamMat, creamMat, creamMat, signFaceMat, creamMat],
	);
	board.position.y = 0.99;
	board.castShadow = true;
	sign.add(board);
	group.add(sign);

	// 横・裏の飾り（正面ファサードは触らない。裏ドアは付けない）
	// 横窓（両側）：クリームの枠＋あたたかい光のガラス
	const windowGlassMat = new THREE.MeshStandardMaterial({
		color: "#ffe9a8",
		emissive: "#ffca6a",
		emissiveIntensity: 0.35,
		roughness: 0.6,
	});
	for (const side of [-1, 1]) {
		const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.98, 0.78), creamMat);
		frame.position.set(side * 2.21, 2.05, 0.2);
		group.add(frame);
		const glass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.82, 0.62), windowGlassMat);
		glass.position.set(side * 2.25, 2.05, 0.2);
		group.add(glass);
	}
	// 裏の丸窓（枠＋ガラス、裏向き）
	const roundFrame = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), creamMat);
	roundFrame.position.set(0, 2.6, -1.81);
	roundFrame.rotation.y = Math.PI;
	group.add(roundFrame);
	const roundGlass = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), windowGlassMat);
	roundGlass.position.set(0, 2.6, -1.83);
	roundGlass.rotation.y = Math.PI;
	group.add(roundGlass);
	// 裏の植え込み（両すみ）
	const bushMat = new THREE.MeshStandardMaterial({ color: "#8fbf7f", roughness: 1 });
	for (const x of [-1.8, 1.8]) {
		const bush = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), bushMat);
		bush.position.set(x, 0.38, -2.35);
		bush.scale.y = 0.8;
		bush.castShadow = true;
		group.add(bush);
	}

	group.traverse((obj) => {
		obj.userData.hall = def.id;
	});
	return group;
}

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

export function initPark(): void {
	const mount = document.getElementById("park-3d");
	if (!mount) return;

	let renderer: THREE.WebGLRenderer;
	try {
		renderer = new THREE.WebGLRenderer({ antialias: true });
	} catch {
		mount.innerHTML =
			'<p class="park-3d__fallback">3Dパークを表示できませんでした。下のボタンから各館に入れます。</p>';
		return;
	}
	renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;
	mount.appendChild(renderer.domElement);

	const scene = new THREE.Scene();
	scene.background = new THREE.Color("#ffeef0");
	scene.fog = new THREE.Fog(new THREE.Color("#ffeef0"), 38, 85);

	const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 120);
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

	// 光
	const hemi = new THREE.HemisphereLight(0xfff6ec, 0xe8d9c8, 1.05);
	scene.add(hemi);
	const sun = new THREE.DirectionalLight(0xffe7c2, 1.6);
	sun.position.set(10, 16, 8);
	sun.castShadow = true;
	sun.shadow.mapSize.set(1024, 1024);
	sun.shadow.camera.left = -16;
	sun.shadow.camera.right = 16;
	sun.shadow.camera.top = 16;
	sun.shadow.camera.bottom = -16;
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

	// 3つの館
	const hallGroups = new Map<HallId, THREE.Group>();
	for (const def of HALLS) {
		const hall = buildHall(def);
		hallGroups.set(def.id, hall);
		scene.add(hall);
	}

	// 木・灯籠・お花
	for (const [x, z, s] of [
		[-11, -4, 1.1],
		[-12, 2, 0.9],
		[11, -3, 1],
		[12, 3, 1.2],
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

	// サイズ調整（画面の幅に合わせて視野も変える。細い画面でも3館と看板が入る）
	function resize() {
		const w = mount.clientWidth || 1;
		const h = mount.clientHeight || 1;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.fov = fovForAspect(camera.aspect);
		camera.updateProjectionMatrix();
	}
	resize();
	const ro = new ResizeObserver(resize);
	ro.observe(mount);

	// 入館・退館
	const hint = document.getElementById("park-3d-hint");
	const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	let currentHall: HallId | null = null;
	let flying = false;

	interface Tween {
		t: number;
		duration: number;
		fromPos: THREE.Vector3;
		toPos: THREE.Vector3;
		fromTarget: THREE.Vector3;
		toTarget: THREE.Vector3;
		onDone: () => void;
	}
	let tween: Tween | null = null;

	function flyTo(toPos: THREE.Vector3, toTarget: THREE.Vector3, onDone: () => void) {
		if (reduceMotion) {
			camera.position.copy(toPos);
			controls.target.copy(toTarget);
			onDone();
			return;
		}
		flying = true;
		controls.enabled = false;
		tween = {
			t: 0,
			duration: 950,
			fromPos: camera.position.clone(),
			toPos: toPos.clone(),
			fromTarget: controls.target.clone(),
			toTarget: toTarget.clone(),
			onDone,
		};
	}

	function showOverlay(id: HallId) {
		const el = document.getElementById(`hall-${id}`);
		if (!el) return;
		el.hidden = false;
		requestAnimationFrame(() => el.classList.add("is-open"));
		document.body.style.overflow = "hidden";
		currentHall = id;
	}

	function hideOverlays() {
		for (const el of document.querySelectorAll<HTMLElement>(".hall-overlay")) {
			el.classList.remove("is-open");
			el.hidden = true;
		}
		document.body.style.overflow = "";
		currentHall = null;
	}

	function enterHall(id: HallId) {
		if (currentHall === id) return;
		const group = hallGroups.get(id);
		if (!group) return;
		const forward = new THREE.Vector3(Math.sin(group.rotation.y), 0, Math.cos(group.rotation.y));
		const doorPos = group.position.clone().add(new THREE.Vector3(0, 1.6, 0));
		const camPos = group.position.clone().add(forward.clone().multiplyScalar(7.5));
		camPos.y = 2.6;
		flyTo(camPos, doorPos, () => showOverlay(id));
		if (history.replaceState) {
			history.replaceState(null, "", `#hall-${id}`);
		}
	}

	function exitHall() {
		hideOverlays();
		if (history.replaceState) {
			history.replaceState(null, "", window.location.pathname);
		}
		flyTo(HOME_POS, HOME_TARGET, () => {
			flying = false;
			controls.enabled = true;
		});
	}

	// クリックで入館（ドラッグと区別する）
	const raycaster = new THREE.Raycaster();
	const pointer = new THREE.Vector2();
	let downX = 0;
	let downY = 0;
	renderer.domElement.addEventListener("pointerdown", (e) => {
		downX = e.clientX;
		downY = e.clientY;
	});
	renderer.domElement.addEventListener("pointerup", (e) => {
		if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6 || flying || currentHall) return;
		const rect = renderer.domElement.getBoundingClientRect();
		pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
		pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(pointer, camera);
		const hits = raycaster.intersectObjects(scene.children, true);
		for (const hit of hits) {
			const hall = hit.object.userData.hall as HallId | undefined;
			if (hall) {
				enterHall(hall);
				return;
			}
		}
	});
	// ホバーでカーソルとヒントを変える
	renderer.domElement.addEventListener("pointermove", (e) => {
		if (flying || currentHall) return;
		const rect = renderer.domElement.getBoundingClientRect();
		pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
		pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
		raycaster.setFromCamera(pointer, camera);
		const hits = raycaster.intersectObjects(scene.children, true);
		const hall = hits.find((h) => h.object.userData.hall)?.object.userData.hall as
			| HallId
			| undefined;
		renderer.domElement.style.cursor = hall ? "pointer" : "grab";
		if (hint) {
			if (hall) {
				const def = HALLS.find((h) => h.id === hall)!;
				hint.textContent = `「${def.name}」— クリックではいる`;
			} else {
				hint.textContent = "ドラッグで見まわす ・ 館をクリックではいる";
			}
		}
	});

	// 入館ボタン・退館ボタン
	for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-enter-hall]")) {
		btn.addEventListener("click", () => {
			const id = btn.dataset.enterHall as HallId;
			enterHall(id);
			document.getElementById("park-3d")?.scrollIntoView({ behavior: "smooth", block: "center" });
		});
	}
	for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-exit-hall]")) {
		btn.addEventListener("click", exitHall);
	}
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && currentHall) exitHall();
	});

	// ハッシュで直接入館（/#hall-app など、旧 #articles は読み物館）
	const hash = window.location.hash.replace("#", "");
	const hashMap: Record<string, HallId> = {
		"hall-app": "app",
		"hall-notes": "notes",
		"hall-contact": "contact",
		articles: "notes",
		app: "app",
	};
	if (hashMap[hash]) {
		const id = hashMap[hash];
		// カメラを館の前に置いてから開く
		const group = hallGroups.get(id)!;
		const forward = new THREE.Vector3(Math.sin(group.rotation.y), 0, Math.cos(group.rotation.y));
		const doorPos = group.position.clone().add(new THREE.Vector3(0, 1.6, 0));
		const camPos = group.position.clone().add(forward.clone().multiplyScalar(7.5));
		camPos.y = 2.6;
		camera.position.copy(camPos);
		controls.target.copy(doorPos);
		showOverlay(id);
	}

	// 描画ループ
	const clock = new THREE.Clock();
	function animate() {
		requestAnimationFrame(animate);
		const dt = Math.min(clock.getDelta(), 0.05);
		const elapsed = clock.elapsedTime;

		if (tween) {
			tween.t += dt * 1000;
			const k = Math.min(tween.t / tween.duration, 1);
			const eased = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
			camera.position.lerpVectors(tween.fromPos, tween.toPos, eased);
			controls.target.lerpVectors(tween.fromTarget, tween.toTarget, eased);
			if (k >= 1) {
				const done = tween.onDone;
				tween = null;
				done();
			}
		}

		for (let i = 0; i < clouds.length; i++) {
			clouds[i].position.x += dt * (0.15 + i * 0.05);
			if (clouds[i].position.x > 26) clouds[i].position.x = -26;
		}
		// 太陽のゆらぎ
		sunBall.position.y = 14 + Math.sin(elapsed * 0.4) * 0.25;

		controls.update();
		renderer.render(scene, camera);
	}
	animate();
}
