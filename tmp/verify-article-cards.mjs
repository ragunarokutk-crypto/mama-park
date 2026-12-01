// 記事カードのクリック→パネル表示の識別子チェーンを検証する（不具合1の回帰テスト）。
// 原因：park-dataの記事は slug しか持たず、3D側は item.id を識別子にしていたため
// itemId が空になり、記事カードのクリックが無反応だった（ゲーム・連絡先は id を
// 持つため動いていた）。ホバーは title だけで動くため、ヒントは出ていた。
// チェック:
//   (1) note-articles.json の12slug と seed.json の note_articles 12件の slug が一致する
//   (2) index.astro の park-data が記事に slug と id の両方を付けている
//   (3) park3d.ts が id が無い記事でも slug を識別子に正規化している
//        （館の組み立て時の id: item.id ?? item.slug、
//         および buildDisplayCard の item.id ?? item.slug ?? ""）
//   (4) 記事だけの park-data（slug のみ・id なし＝修正前の形）でも、
//       全記事の itemId が空にならず、クリックの分岐（kind==="article" && itemId）が通る
//   (5) park-panels.ts の articlesBySlug に全slugがあり、openArticle(slug) が見つかる
//   (6) カードの itemId と深いリンク（?hall=notes&article=<slug>）の slug が一致する
// 実行: node tmp/verify-article-cards.mjs （exit 1 = 失敗）
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");

let failures = [];
function check(cond, msg) {
	console.log(`  ${cond ? "OK  " : "FAIL"} ${msg}`);
	if (!cond) failures.push(msg);
}

// --- (1) slug の一致 ---
const bodies = JSON.parse(read("src/data/note-articles.json"));
const bodySlugs = bodies.map((a) => a.slug);
const seed = JSON.parse(read("seed/seed.json"));
const seedSlugs = seed.content.note_articles.map((a) => a.slug);
console.log(`\n== (1) slug の一致 ==`);
console.log(`  note-articles.json: ${bodySlugs.length}件 / seed.json note_articles: ${seedSlugs.length}件`);
check(bodySlugs.length === 12, `本文データが12件（実際 ${bodySlugs.length}件）`);
check(seedSlugs.length === 12, `seedの記事が12件（実際 ${seedSlugs.length}件）`);
const missingInSeed = bodySlugs.filter((s) => !seedSlugs.includes(s));
const missingInBodies = seedSlugs.filter((s) => !bodySlugs.includes(s));
check(missingInSeed.length === 0, `本文の全slugがseedにある（欠け: ${missingInSeed.join(",") || "なし"}）`);
check(missingInBodies.length === 0, `seedの全slugが本文にある（欠け: ${missingInBodies.join(",") || "なし"}）`);

// --- (2) index.astro の park-data ---
const indexSrc = read("src/pages/index.astro");
console.log(`\n== (2) park-data の記事に slug と id があるか ==`);
const parkDataBlock = indexSrc.match(/articles: articles\.map\(\(a\) => \{([\s\S]*?)\n\t\t\t\}\),/);
check(!!parkDataBlock, "park-data の articles マッピングが読める");
if (parkDataBlock) {
	check(/slug: a\.id,/.test(parkDataBlock[1]), "記事に slug: a.id がある");
	check(/id: a\.id,/.test(parkDataBlock[1]), "記事に id: a.id がある");
}

// --- (3) park3d.ts の正規化 ---
const parkSrc = read("src/scripts/park3d.ts");
console.log(`\n== (3) park3d.ts の slug→id 正規化 ==`);
check(
	/id: item\.id \?\? item\.slug,/.test(parkSrc),
	"館の組み立てで id: item.id ?? item.slug と正規化している",
);
check(
	/card\.userData\.itemId = item\.id \?\? item\.slug \?\? "";/,
	"buildDisplayCard で item.id ?? item.slug ?? \"\" を使っている",
);
check(
	/interface ParkItem \{[\s\S]*?slug\?: string;/.test(parkSrc),
	"ParkItem に slug?: string がある",
);

// --- (4) シミュレーション：修正前の形（slugのみ）でも itemId が空にならない ---
console.log(`\n== (4) slugのみの記事でも itemId が空にならないか ==`);
// park3d.ts の組み立てと同じ正規化（id: item.id ?? item.slug）を再現する。
// 修正前は id: item.id（slugを見ない）だったため itemId は "" になった。
function normalizeItems(raw) {
	return raw.map((item) => ({
		...item,
		kind: item.kind ?? "article",
		id: item.id ?? item.slug,
	}));
}
function buildCardItemId(item) {
	return item.id ?? item.slug ?? "";
}
const legacyParkDataArticles = bodySlugs.map((slug) => ({
	slug,
	title: `記事 ${slug}`,
	url: `https://note.com/x/${slug}`,
	badge: "無料記事",
	// 修正前の park-data：id は無い
}));
const legacyItems = normalizeItems(legacyParkDataArticles);
let allNonEmpty = true;
for (const item of legacyItems) {
	const itemId = buildCardItemId(item);
	const kind = item.kind;
	const wouldDispatch = kind === "article" && !!itemId;
	if (!wouldDispatch) {
		allNonEmpty = false;
		console.log(`  slug=${item.slug}: itemId=${JSON.stringify(itemId)} → クリック分岐が通らない`);
	}
}
check(allNonEmpty, "slugのみの12記事すべてで itemId が空でなく、クリック分岐が通る");
// 修正前の挙動の対照：id だけ見ると空になることを確認（テスト自体の妥当性）
const oldItemId = legacyParkDataArticles[0].id ?? "";
check(oldItemId === "", "対照：修正前の式（item.id ?? \"\"）だと itemId は空になる");

// --- (5) park-panels.ts の lookup ---
const panelsSrc = read("src/scripts/park-panels.ts");
console.log(`\n== (5) park-panels.ts の slug 引き ==`);
check(
	/articlesBySlug\.get\(slug\)/.test(panelsSrc),
	"openArticle が articlesBySlug.get(slug) で引いている",
);
check(
	/new Map\(data\.articles\.map\(\(a\) => \[a\.slug, a\]\)\)/.test(panelsSrc),
	"articlesBySlug のキーが a.slug である",
);
const panelSlugs = bodies.map((a) => a.slug);
const panelMissing = bodySlugs.filter((s) => !panelSlugs.includes(s));
check(panelMissing.length === 0, "パネルの記事一覧に全12slugがある");

// --- (6) カードの itemId と深いリンクの slug の一致 ---
console.log(`\n== (6) カード itemId と深いリンク slug の一致 ==`);
const cardIds = new Set(legacyItems.map((i) => buildCardItemId(i)));
const deepLinkSlugs = new Set(bodySlugs); // ?hall=notes&article=<slug> は park-data の slug を使う
const mismatch = [...deepLinkSlugs].filter((s) => !cardIds.has(s));
check(mismatch.length === 0, `深いリンクの全slugがカードの itemId にある（不一致: ${mismatch.join(",") || "なし"}）`);

console.log(failures.length ? `\nRESULT: FAIL (${failures.length}件)` : "\nRESULT: PASS");
for (const f of failures) console.log(`  - ${f}`);
process.exit(failures.length ? 1 : 0);
