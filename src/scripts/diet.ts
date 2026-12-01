/**
 * 産後ダイエット — 奥の院の館内オーバーレイパネルに mount するモジュール。
 * ゲームのパターン（src/scripts/games/kuma-sagashi.ts）に倣う：
 * mount(root: HTMLElement): () => void、スコープ付きCSS、destroy時のタイマー停止。
 *
 * 動画は存在しないため、偽の動画プレイヤーや偽サムネイルは作らない。
 * 「動画ではなく、ガイド付きルーティンです」とパネル内に明記する。
 * 食事の評価は内蔵の簡易ガイドのみ（あすけん並みの精密評価ではない）。
 * カロリー等の数値は出さない。
 */

export const DIET_LOG_KEY = "mama-park-diet-log-v1";
export const DIET_MEAL_KEY = "mama-park-diet-meal-v1";
export const DIET_CONCERN_KEY = "mama-park-diet-concern-v1";

type ConcernId = "legs" | "belly" | "full" | "pelvis";
type LogKind = "routine" | "other";
type MealCategory = "主食" | "主菜（たんぱく質）" | "副菜（野菜）" | "汁物" | "間食・甘いもの";

interface Step {
	name: string;
	seconds: number;
	tip: string;
}
interface DayMenu {
	title: string;
	steps: Step[];
}
interface Concern {
	id: ConcernId;
	label: string;
	emoji: string;
	desc: string;
	/** 曜日順（0=日曜 … 6=土曜）の7日分メニュー */
	menus: DayMenu[];
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

const CONCERNS: Concern[] = [
	{
		id: "legs",
		label: "脚やせ",
		emoji: "🦵",
		desc: "太もも・ふくらはぎをじっくり動かして、むくみもスッキリ。",
		menus: [
			{ title: "すっきり脚リセット", steps: [
				{ name: "スクワット（ゆっくり）", seconds: 60, tip: "膝がつま先より前に出ないように" },
				{ name: "かかと上げ下げ", seconds: 60, tip: "壁に手をついてOK。ふくらはぎを意識" },
				{ name: "内もも寄せ", seconds: 60, tip: "両膝をぎゅっと寄せて5秒キープを繰り返す" },
				{ name: "脚パカ（仰向け）", seconds: 60, tip: "腰が反らない範囲でゆっくり開閉" },
				{ name: "ふくらはぎストレッチ", seconds: 60, tip: "壁に手をつき、後ろ脚のかかとを床に" },
			] },
			{ title: "太もも引き締め", steps: [
				{ name: "ワイドスクワット", seconds: 60, tip: "足を広めに、つま先は外向き" },
				{ name: "ランジ（左右交互）", seconds: 60, tip: "前の膝は90度、後ろ膝は床すれすれ" },
				{ name: "内ももボール寄せ", seconds: 60, tip: "クッションを膝に挟んでぎゅっと寄せる" },
				{ name: "横向き脚上げ（右）", seconds: 45, tip: "骨盤が倒れないように" },
				{ name: "横向き脚上げ（左）", seconds: 45, tip: "呼吸を止めないで" },
				{ name: "太もも前ストレッチ", seconds: 30, tip: "立って足首を持ち、膝をそろえる" },
			] },
			{ title: "むくみ流しデー", steps: [
				{ name: "足首回し（左右）", seconds: 60, tip: "大きくゆっくり回す" },
				{ name: "かかと上げ下げ", seconds: 60, tip: "上がるときにふくらはぎをぎゅっと" },
				{ name: "ふくらはぎマッサージ", seconds: 60, tip: "下から上へ、手のひらでさする" },
				{ name: "脚上げ（壁に脚を預ける）", seconds: 60, tip: "壁に脚を上げてリラックス" },
				{ name: "深呼吸＋全身伸び", seconds: 60, tip: "鼻から吸って口からゆっくり吐く" },
			] },
			{ title: "ヒップ＆脚", steps: [
				{ name: "ヒップリフト", seconds: 60, tip: "お尻を上げて2秒キープ" },
				{ name: "スクワット", seconds: 60, tip: "お尻を後ろに引くイメージで" },
				{ name: "片脚ヒップリフト（右）", seconds: 45, tip: "骨盤が傾かないように" },
				{ name: "片脚ヒップリフト（左）", seconds: 45, tip: "きつければ両脚でOK" },
				{ name: "お尻ストレッチ", seconds: 60, tip: "仰向けで膝を抱えてゆっくり" },
				{ name: "股関節ストレッチ", seconds: 30, tip: "あぐらで膝を軽く押す" },
			] },
			{ title: "すきま脚トレ", steps: [
				{ name: "壁スクワット", seconds: 60, tip: "背中を壁につけて膝90度" },
				{ name: "つま先立ちキープ", seconds: 60, tip: "壁に手をついて、かかとを上げたまま" },
				{ name: "内もも寄せ", seconds: 60, tip: "座ったまま膝を寄せ合う" },
				{ name: "脚パカ", seconds: 60, tip: "お腹に力を入れて腰を守る" },
				{ name: "ふくらはぎストレッチ", seconds: 60, tip: "段差にかかとを乗せて伸ばす" },
			] },
			{ title: "脚全体サーキット", steps: [
				{ name: "スクワット", seconds: 45, tip: "リズムよく、浅くてもOK" },
				{ name: "ランジ", seconds: 45, tip: "左右交互に" },
				{ name: "かかと上げ下げ", seconds: 45, tip: "テンポよく" },
				{ name: "ヒップリフト", seconds: 45, tip: "お尻をしっかり上げる" },
				{ name: "脚パカ", seconds: 45, tip: "ゆっくり丁寧に" },
				{ name: "全身ストレッチ", seconds: 75, tip: "脚まわりを中心にほぐす" },
			] },
			{ title: "ゆる脚ケア", steps: [
				{ name: "足首回し", seconds: 60, tip: "左右10回ずつ" },
				{ name: "ふくらはぎマッサージ", seconds: 60, tip: "気持ちいい強さで" },
				{ name: "太ももストレッチ", seconds: 60, tip: "呼吸に合わせて伸ばす" },
				{ name: "脚上げリラックス", seconds: 60, tip: "壁に脚を預けて深呼吸" },
				{ name: "全身の伸び", seconds: 60, tip: "手足を大きく伸ばしてリセット" },
			] },
		],
	},
	{
		id: "belly",
		label: "おなかやせ",
		emoji: "🌸",
		desc: "お腹まわりを中心に、呼吸と一緒にじわっと引き締め。",
		menus: [
			{ title: "お腹スイッチオン", steps: [
				{ name: "ドローイン（お腹をへこませる）", seconds: 60, tip: "息を吐きながらおへそを背中に近づける" },
				{ name: "膝立てツイスト", seconds: 60, tip: "膝を左右にゆっくり倒す" },
				{ name: "プランク（膝つきOK）", seconds: 60, tip: "腰が落ちないように一直線を意識" },
				{ name: "腹式呼吸", seconds: 60, tip: "お腹をふくらませて吸い、へこませて吐く" },
				{ name: "お腹ストレッチ", seconds: 60, tip: "うつ伏せで上体を軽く起こす" },
			] },
			{ title: "くびれメイク", steps: [
				{ name: "サイドプランク（右・膝つきOK）", seconds: 45, tip: "体を一直線に" },
				{ name: "サイドプランク（左・膝つきOK）", seconds: 45, tip: "きつければ短めでOK" },
				{ name: "膝立てツイスト", seconds: 60, tip: "肩が浮かない範囲で" },
				{ name: "ドローイン", seconds: 60, tip: "日常生活でも使える呼吸" },
				{ name: "わき腹ストレッチ", seconds: 60, tip: "片手を上げて体を横に倒す" },
				{ name: "深呼吸", seconds: 30, tip: "ゆっくり吐ききる" },
			] },
			{ title: "下腹引き締め", steps: [
				{ name: "膝引き寄せ（仰向け）", seconds: 60, tip: "腰が反らないようにお腹に力を入れる" },
				{ name: "ヒップリフト", seconds: 60, tip: "お尻を上げるのは小さくてOK" },
				{ name: "プランク", seconds: 60, tip: "お尻が上がりすぎないように" },
				{ name: "ドローイン", seconds: 60, tip: "吐く息でお腹をへこませる" },
				{ name: "お腹ストレッチ", seconds: 60, tip: "気持ちいい範囲で伸ばす" },
			] },
			{ title: "体幹リセット", steps: [
				{ name: "プランク", seconds: 60, tip: "頭からかかとまで一直線" },
				{ name: "膝立てツイスト", seconds: 60, tip: "ゆっくり、呼吸に合わせて" },
				{ name: "ドローイン", seconds: 60, tip: "お腹の奥の筋肉を意識" },
				{ name: "ヒップリフト", seconds: 60, tip: "お腹とお尻に同時に力を入れる" },
				{ name: "腹式呼吸", seconds: 60, tip: "吸うより吐くを長く" },
			] },
			{ title: "お腹すっきり", steps: [
				{ name: "膝引き寄せ", seconds: 60, tip: "腰を床につけたまま" },
				{ name: "サイドツイスト", seconds: 60, tip: "左右交互にゆっくり" },
				{ name: "ドローイン", seconds: 60, tip: "座ったままでもできる" },
				{ name: "プランク（膝つき）", seconds: 60, tip: "30秒でもOK、無理しない" },
				{ name: "お腹まわりストレッチ", seconds: 60, tip: "体をねじってほぐす" },
			] },
			{ title: "お腹サーキット", steps: [
				{ name: "ドローイン", seconds: 45, tip: "呼吸を意識" },
				{ name: "膝立てツイスト", seconds: 45, tip: "リズムよく" },
				{ name: "プランク", seconds: 45, tip: "一直線をキープ" },
				{ name: "膝引き寄せ", seconds: 45, tip: "お腹に力を入れて" },
				{ name: "ヒップリフト", seconds: 45, tip: "小さな動きでOK" },
				{ name: "腹式呼吸＋ストレッチ", seconds: 75, tip: "ゆっくり整える" },
			] },
			{ title: "ゆるお腹ケア", steps: [
				{ name: "腹式呼吸", seconds: 60, tip: "お腹のふくらみを感じる" },
				{ name: "お腹マッサージ", seconds: 60, tip: "時計回りにやさしくさする" },
				{ name: "膝立てツイスト", seconds: 60, tip: "気持ちいい範囲で" },
				{ name: "わき腹ストレッチ", seconds: 60, tip: "呼吸に合わせて" },
				{ name: "深呼吸", seconds: 60, tip: "全身の力を抜く" },
			] },
		],
	},
	{
		id: "full",
		label: "全身引き締め",
		emoji: "✨",
		desc: "全身をまんべんなく動かして、代謝アップ＆すっきりボディ。",
		menus: [
			{ title: "全身スイッチオン", steps: [
				{ name: "スクワット", seconds: 60, tip: "お尻を後ろに引いて" },
				{ name: "プランク", seconds: 60, tip: "体を一直線に" },
				{ name: "ランジ", seconds: 60, tip: "左右交互に" },
				{ name: "ヒップリフト", seconds: 60, tip: "お尻を上げてキープ" },
				{ name: "全身ストレッチ", seconds: 60, tip: "手足を大きく伸ばす" },
			] },
			{ title: "代謝アップサーキット", steps: [
				{ name: "スクワット", seconds: 45, tip: "テンポよく" },
				{ name: "プランク", seconds: 45, tip: "呼吸を止めないで" },
				{ name: "膝引き寄せ", seconds: 45, tip: "お腹に力を入れて" },
				{ name: "ランジ", seconds: 45, tip: "大きく踏み出す" },
				{ name: "かかと上げ下げ", seconds: 45, tip: "ふくらはぎを意識" },
				{ name: "ストレッチ", seconds: 75, tip: "全身をほぐして終了" },
			] },
			{ title: "上半身＋下半身", steps: [
				{ name: "壁腕立て（膝つきOK）", seconds: 60, tip: "壁に手をついてゆっくり" },
				{ name: "スクワット", seconds: 60, tip: "膝はつま先の向きに" },
				{ name: "サイドプランク（右）", seconds: 45, tip: "膝つきでもOK" },
				{ name: "サイドプランク（左）", seconds: 45, tip: "無理せず短めでも" },
				{ name: "ヒップリフト", seconds: 60, tip: "お尻とお腹に力を入れる" },
				{ name: "全身ストレッチ", seconds: 30, tip: "深呼吸しながら" },
			] },
			{ title: "すきま全身トレ", steps: [
				{ name: "ドローイン", seconds: 60, tip: "座ったままでもOK" },
				{ name: "壁スクワット", seconds: 60, tip: "背中を壁にぴったり" },
				{ name: "かかと上げ下げ", seconds: 60, tip: "壁に手をついて" },
				{ name: "肩回し＋背伸び", seconds: 60, tip: "肩こりほぐしにも" },
				{ name: "深呼吸", seconds: 60, tip: "ゆっくり吐ききる" },
			] },
			{ title: "バランス＆体幹", steps: [
				{ name: "片脚立ち（右）", seconds: 45, tip: "壁に手をついてOK" },
				{ name: "片脚立ち（左）", seconds: 45, tip: "お腹に力を入れて" },
				{ name: "プランク", seconds: 60, tip: "一直線をキープ" },
				{ name: "ランジ", seconds: 60, tip: "ゆっくり丁寧に" },
				{ name: "ヒップリフト", seconds: 60, tip: "お尻をしっかり上げる" },
				{ name: "全身ストレッチ", seconds: 30, tip: "ほぐして終了" },
			] },
			{ title: "全身サーキット2", steps: [
				{ name: "スクワット", seconds: 45, tip: "リズムよく" },
				{ name: "壁腕立て", seconds: 45, tip: "胸を開いて" },
				{ name: "プランク", seconds: 45, tip: "腰が落ちないように" },
				{ name: "脚パカ", seconds: 45, tip: "内ももを意識" },
				{ name: "膝立てツイスト", seconds: 45, tip: "呼吸に合わせて" },
				{ name: "ストレッチ", seconds: 75, tip: "ゆっくり整える" },
			] },
			{ title: "ゆる全身ケア", steps: [
				{ name: "肩回し", seconds: 60, tip: "大きくゆっくり" },
				{ name: "背伸び＋深呼吸", seconds: 60, tip: "全身に酸素を" },
				{ name: "股関節ストレッチ", seconds: 60, tip: "あぐらでゆっくり" },
				{ name: "脚上げリラックス", seconds: 60, tip: "壁に脚を預ける" },
				{ name: "全身の伸び", seconds: 60, tip: "手足を大きく伸ばす" },
			] },
		],
	},
	{
		id: "pelvis",
		label: "産後骨盤ケア",
		emoji: "🤱",
		desc: "骨盤まわりをやさしく整える、産後の体に寄り添うメニュー。無理のない範囲で。",
		menus: [
			{ title: "骨盤リセット入門", steps: [
				{ name: "骨盤底筋トレーニング", seconds: 60, tip: "おしっこを我慢するイメージでぎゅっと締めてゆるめる" },
				{ name: "腹式呼吸", seconds: 60, tip: "お腹をふくらませて吸い、へこませて吐く" },
				{ name: "骨盤まわし（座位）", seconds: 60, tip: "小さな円を描くようにゆっくり" },
				{ name: "股関節ストレッチ", seconds: 60, tip: "あぐらで膝を軽く押す" },
				{ name: "深呼吸", seconds: 60, tip: "力を抜いてリラックス" },
			] },
			{ title: "骨盤底筋デー", steps: [
				{ name: "骨盤底筋トレーニング", seconds: 60, tip: "10秒締めて10秒ゆるめるを繰り返す" },
				{ name: "ドローイン", seconds: 60, tip: "お腹の奥を意識" },
				{ name: "ヒップリフト（小さく）", seconds: 60, tip: "お尻を少し上げるだけでOK" },
				{ name: "股関節ストレッチ", seconds: 60, tip: "呼吸に合わせて" },
				{ name: "腹式呼吸", seconds: 60, tip: "ゆっくり吐ききる" },
			] },
			{ title: "骨盤まわりほぐし", steps: [
				{ name: "骨盤まわし", seconds: 60, tip: "左右ゆっくり大きく" },
				{ name: "お尻ストレッチ", seconds: 60, tip: "仰向けで膝を抱える" },
				{ name: "股関節ストレッチ", seconds: 60, tip: "無理のない範囲で" },
				{ name: "骨盤底筋トレーニング", seconds: 60, tip: "短く締めてゆるめる" },
				{ name: "深呼吸", seconds: 60, tip: "全身の力を抜く" },
			] },
			{ title: "体幹と骨盤", steps: [
				{ name: "骨盤底筋トレーニング", seconds: 60, tip: "呼吸と一緒に締める・ゆるめる" },
				{ name: "ドローイン", seconds: 60, tip: "おへそを背中に近づけるイメージ" },
				{ name: "ヒップリフト（小さく）", seconds: 60, tip: "腰が反らないように" },
				{ name: "膝立てツイスト", seconds: 60, tip: "ゆっくり、肩を浮かさず" },
				{ name: "腹式呼吸", seconds: 60, tip: "吸うより吐くを長く" },
			] },
			{ title: "ゆる骨盤ケア", steps: [
				{ name: "骨盤まわし", seconds: 60, tip: "座ったままでOK" },
				{ name: "お尻マッサージ", seconds: 60, tip: "手のひらで円を描く" },
				{ name: "股関節ストレッチ", seconds: 60, tip: "気持ちいい範囲で" },
				{ name: "骨盤底筋トレーニング", seconds: 60, tip: "短いキープでOK" },
				{ name: "深呼吸", seconds: 60, tip: "リラックスして終了" },
			] },
			{ title: "骨盤サーキット", steps: [
				{ name: "骨盤底筋トレーニング", seconds: 45, tip: "締めてゆるめる" },
				{ name: "ドローイン", seconds: 45, tip: "呼吸に合わせて" },
				{ name: "ヒップリフト（小さく）", seconds: 45, tip: "小さな動きで" },
				{ name: "骨盤まわし", seconds: 45, tip: "ゆっくり大きく" },
				{ name: "股関節ストレッチ", seconds: 45, tip: "丁寧に伸ばす" },
				{ name: "腹式呼吸", seconds: 75, tip: "ゆっくり整える" },
			] },
			{ title: "週末リラックス骨盤", steps: [
				{ name: "腹式呼吸", seconds: 60, tip: "お腹のふくらみを感じる" },
				{ name: "お尻ストレッチ", seconds: 60, tip: "膝を抱えてゆっくり" },
				{ name: "骨盤まわし", seconds: 60, tip: "左右ゆっくり" },
				{ name: "脚上げリラックス", seconds: 60, tip: "壁に脚を預けて" },
				{ name: "深呼吸", seconds: 60, tip: "1週間おつかれさま" },
			] },
		],
	},
];

const MEAL_CATEGORIES: MealCategory[] = [
	"主食",
	"主菜（たんぱく質）",
	"副菜（野菜）",
	"汁物",
	"間食・甘いもの",
];

const CSS = `
.pg-diet { font-size: 1rem; line-height: 1.8; }
.pg-diet h3 { margin: 18px 0 8px; font-size: 1.05rem; }
.pg-diet h3:first-child { margin-top: 0; }
.pg-diet p { margin: 0 0 10px; }
.pg-diet .pg-diet--note { padding: 10px 12px; border-radius: 10px; background: #fdf1f2; border: 1px solid #f2c9cf; font-size: 0.9rem; color: #7a4a52; }
.pg-diet .pg-diet--tabs { display: flex; gap: 8px; margin: 14px 0; flex-wrap: wrap; }
.pg-diet .pg-diet--tab { flex: 1; min-width: 90px; padding: 8px 6px; border: 2px solid #e8c9cd; border-radius: 999px; background: #fff; color: #8a5560; font-size: 0.9rem; font-weight: 700; cursor: pointer; }
.pg-diet .pg-diet--tab[aria-selected="true"] { background: #d96a7e; border-color: #d96a7e; color: #fffdf6; }
.pg-diet .pg-diet--concerns { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
@media (max-width: 480px) { .pg-diet .pg-diet--concerns { grid-template-columns: 1fr; } }
.pg-diet .pg-diet--concern { padding: 10px 12px; border: 2px solid #e8c9cd; border-radius: 12px; background: #fff; cursor: pointer; text-align: left; font-size: 0.95rem; }
.pg-diet .pg-diet--concern[aria-pressed="true"] { border-color: #d96a7e; background: #fdf1f2; font-weight: 700; }
.pg-diet .pg-diet--concern small { display: block; font-weight: 400; color: #8a5560; font-size: 0.8rem; line-height: 1.5; }
.pg-diet .pg-diet--weekdays { display: flex; gap: 4px; margin: 8px 0 12px; flex-wrap: wrap; }
.pg-diet .pg-diet--weekday { width: 34px; height: 34px; border-radius: 50%; border: 1px solid #e8c9cd; background: #fff; cursor: pointer; font-size: 0.85rem; }
.pg-diet .pg-diet--weekday[aria-pressed="true"] { background: #d96a7e; border-color: #d96a7e; color: #fffdf6; font-weight: 700; }
.pg-diet .pg-diet--steps { list-style: none; margin: 0 0 12px; padding: 0; }
.pg-diet .pg-diet--steps li { display: flex; gap: 8px; align-items: baseline; padding: 8px 10px; border-bottom: 1px solid #f3e3e5; }
.pg-diet .pg-diet--steps li.pg-diet--done-step { background: #fdf1f2; }
.pg-diet .pg-diet--steps li.pg-diet--current-step { background: #fdeef0; font-weight: 700; }
.pg-diet .pg-diet--step-num { flex-shrink: 0; width: 1.6em; height: 1.6em; border-radius: 50%; background: #d96a7e; color: #fffdf6; text-align: center; line-height: 1.6em; font-size: 0.85rem; }
.pg-diet .pg-diet--step-sec { margin-left: auto; flex-shrink: 0; color: #8a5560; font-size: 0.85rem; white-space: nowrap; }
.pg-diet .pg-diet--tip { font-size: 0.85rem; color: #8a5560; }
.pg-diet .pg-diet--timer { text-align: center; padding: 14px; border-radius: 14px; background: #fdf1f2; border: 2px solid #f2c9cf; margin-bottom: 12px; }
.pg-diet .pg-diet--timer-count { font-size: 2.4rem; font-weight: 700; line-height: 1.2; color: #b64a5e; font-variant-numeric: tabular-nums; }
.pg-diet .pg-diet--timer-step { font-weight: 700; }
.pg-diet .pg-diet--progress { height: 10px; border-radius: 999px; background: #f3e3e5; overflow: hidden; margin: 10px 0 4px; }
.pg-diet .pg-diet--progress-bar { height: 100%; background: #d96a7e; width: 0%; transition: width 0.3s; }
.pg-diet .pg-diet--actions { display: flex; gap: 8px; flex-wrap: wrap; margin: 10px 0; }
.pg-diet .pg-diet--btn { padding: 10px 16px; border-radius: 999px; border: 0; background: #d96a7e; color: #fffdf6; font-weight: 700; font-size: 0.95rem; cursor: pointer; }
.pg-diet .pg-diet--btn--ghost { background: #fff; color: #8a5560; border: 2px solid #e8c9cd; }
.pg-diet .pg-diet--btn:disabled { opacity: 0.5; cursor: default; }
.pg-diet .pg-diet--done { padding: 14px; border-radius: 12px; background: #fdf1f2; border: 2px solid #d96a7e; text-align: center; font-weight: 700; }
.pg-diet .pg-diet--cal-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.pg-diet .pg-diet--cal-head strong { font-size: 1.05rem; }
.pg-diet .pg-diet--cal-nav { padding: 6px 12px; border-radius: 999px; border: 2px solid #e8c9cd; background: #fff; cursor: pointer; font-weight: 700; color: #8a5560; }
.pg-diet .pg-diet--cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; }
.pg-diet .pg-diet--cal-dow { text-align: center; font-size: 0.8rem; color: #8a5560; font-weight: 700; padding: 4px 0; }
.pg-diet .pg-diet--cal-day { aspect-ratio: 1; border: 1px solid #f3e3e5; border-radius: 8px; background: #fff; cursor: pointer; font-size: 0.9rem; position: relative; padding: 2px; }
.pg-diet .pg-diet--cal-day--empty { background: transparent; border-color: transparent; cursor: default; }
.pg-diet .pg-diet--cal-day--today { border-color: #d96a7e; border-width: 2px; font-weight: 700; }
.pg-diet .pg-diet--cal-day--selected { background: #fdeef0; }
.pg-diet .pg-diet--cal-day--routine::after { content: "●"; position: absolute; right: 3px; bottom: 0; color: #d96a7e; font-size: 0.7rem; }
.pg-diet .pg-diet--cal-day--other::after { content: "▲"; position: absolute; right: 3px; bottom: 0; color: #b97f2a; font-size: 0.7rem; }
.pg-diet .pg-diet--cal-legend { font-size: 0.85rem; color: #8a5560; margin: 8px 0; }
.pg-diet .pg-diet--cal-selected { padding: 12px; border-radius: 12px; background: #fff; border: 1px solid #e8c9cd; margin-top: 8px; }
.pg-diet .pg-diet--chips { display: flex; gap: 6px; flex-wrap: wrap; margin: 8px 0; }
.pg-diet .pg-diet--chip { padding: 6px 12px; border-radius: 999px; border: 2px solid #e8c9cd; background: #fff; cursor: pointer; font-size: 0.85rem; }
.pg-diet .pg-diet--chip[aria-pressed="true"] { background: #d96a7e; border-color: #d96a7e; color: #fffdf6; font-weight: 700; }
.pg-diet .pg-diet--input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 2px solid #e8c9cd; border-radius: 10px; font-size: 1rem; background: #fff; }
.pg-diet .pg-diet--meal-list { list-style: none; margin: 0 0 10px; padding: 0; }
.pg-diet .pg-diet--meal-list li { display: flex; gap: 8px; align-items: baseline; padding: 8px 4px; border-bottom: 1px solid #f3e3e5; }
.pg-diet .pg-diet--meal-cat { flex-shrink: 0; font-size: 0.75rem; background: #fdeef0; color: #8a5560; border-radius: 999px; padding: 2px 8px; }
.pg-diet .pg-diet--meal-del { margin-left: auto; flex-shrink: 0; border: 0; background: none; color: #b64a5e; cursor: pointer; font-size: 0.85rem; }
.pg-diet .pg-diet--advice { padding: 12px; border-radius: 12px; background: #fff8e6; border: 1px solid #ecd9a8; }
.pg-diet .pg-diet--advice ul { margin: 6px 0 0; padding-left: 1.2em; }
.pg-diet .pg-diet--advice li { margin-bottom: 4px; }
.pg-diet .pg-diet--small { font-size: 0.85rem; color: #8a5560; }
.pg-diet .pg-diet--count { font-weight: 700; color: #b64a5e; }
`;

const MARKUP = `
<div class="pg-diet">
	<p class="pg-diet--note">動画ではなく、ガイド付きルーティンです。1日5分、タイマーに合わせて体を動かしましょう。体調が悪い日や、産後すぐで不安があるときは無理をせず、気になる場合は医師に相談してください。</p>
	<div class="pg-diet--tabs" role="tablist" aria-label="ダイエットの機能">
		<button type="button" class="pg-diet--tab" role="tab" data-tab="routine" aria-selected="true">今日の5分メニュー</button>
		<button type="button" class="pg-diet--tab" role="tab" data-tab="calendar" aria-selected="false">カレンダー</button>
		<button type="button" class="pg-diet--tab" role="tab" data-tab="meal" aria-selected="false">食事の記録</button>
	</div>

	<section data-panel="routine">
		<h3>あなたの悩みを選んでください</h3>
		<div class="pg-diet--concerns" id="concerns"></div>
		<h3>曜日のメニュー</h3>
		<div class="pg-diet--weekdays" id="weekdays"></div>
		<p><strong id="menu-title"></strong> <span class="pg-diet--small" id="menu-total"></span></p>
		<div class="pg-diet--timer" id="timer" hidden>
			<div class="pg-diet--timer-step" id="timer-step"></div>
			<div class="pg-diet--timer-count" id="timer-count" aria-live="polite"></div>
			<div class="pg-diet--progress"><div class="pg-diet--progress-bar" id="timer-bar"></div></div>
			<div class="pg-diet--small" id="timer-total"></div>
		</div>
		<ol class="pg-diet--steps" id="steps"></ol>
		<div class="pg-diet--actions">
			<button type="button" class="pg-diet--btn" id="start-btn">5分ルーティンをはじめる</button>
			<button type="button" class="pg-diet--btn pg-diet--btn--ghost" id="pause-btn" hidden>一時停止</button>
			<button type="button" class="pg-diet--btn pg-diet--btn--ghost" id="next-btn" hidden>次へ</button>
			<button type="button" class="pg-diet--btn pg-diet--btn--ghost" id="stop-btn" hidden>やめる</button>
		</div>
		<div class="pg-diet--done" id="done" hidden>
			<p>🎉 5分ルーティン完了！よくがんばりました😊</p>
			<p class="pg-diet--small" id="done-note"></p>
		</div>
		<p class="pg-diet--small">※ 有料プラン化は検討中です。今はすべての機能を無料で使えます。</p>
	</section>

	<section data-panel="calendar" hidden>
		<h3>やった日の記録</h3>
		<div class="pg-diet--cal-head">
			<button type="button" class="pg-diet--cal-nav" id="cal-prev" aria-label="前月">← 前月</button>
			<strong id="cal-title"></strong>
			<button type="button" class="pg-diet--cal-nav" id="cal-next" aria-label="次月">次月 →</button>
		</div>
		<div class="pg-diet--cal-grid" id="cal-grid"></div>
		<p class="pg-diet--cal-legend">● ＝5分メニュー完了　▲ ＝ほかのメニュー　日付をタップして記録できます。</p>
		<p>今月の実施日数：<span class="pg-diet--count" id="cal-count">0日</span></p>
		<div class="pg-diet--cal-selected" id="cal-selected" hidden>
			<p><strong id="cal-selected-date"></strong></p>
			<p class="pg-diet--small" id="cal-selected-status"></p>
			<div class="pg-diet--actions">
				<button type="button" class="pg-diet--btn" data-log="routine">5分メニュー完了で記録</button>
				<button type="button" class="pg-diet--btn" data-log="other">ほかのメニューで記録</button>
				<button type="button" class="pg-diet--btn pg-diet--btn--ghost" data-log="clear">記録を消す</button>
			</div>
		</div>
	</section>

	<section data-panel="meal" hidden>
		<h3>今日食べたものを記録</h3>
		<label for="meal-input" class="pg-diet--small">食べたもの（自由入力）</label>
		<input type="text" class="pg-diet--input" id="meal-input" placeholder="例：ごはん、味噌汁、焼き魚、サラダ" autocomplete="off">
		<p class="pg-diet--small">分類を選んでください（1つ）</p>
		<div class="pg-diet--chips" id="meal-chips"></div>
		<div class="pg-diet--actions">
			<button type="button" class="pg-diet--btn" id="meal-add">記録する</button>
		</div>
		<p class="pg-diet--small" id="meal-error" hidden>食べたものと分類を入力してください。</p>
		<h3>今日の記録</h3>
		<ul class="pg-diet--meal-list" id="meal-list"></ul>
		<p class="pg-diet--small" id="meal-empty">まだ今日の記録はありません。</p>
		<div class="pg-diet--advice" id="meal-advice" hidden>
			<strong>今日のひとことアドバイス</strong>
			<ul id="meal-advice-list"></ul>
			<p class="pg-diet--small">※ 簡易ガイドによる目安です。あすけんのような精密な栄養評価ではありません。体調や持病がある方は、医師や管理栄養士にご相談ください。</p>
		</div>
	</section>
</div>
`;

function dateKey(d: Date): string {
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}-${m}-${day}`;
}

function loadJson<T>(key: string, fallback: T): T {
	try {
		const raw = window.localStorage.getItem(key);
		if (!raw) return fallback;
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}

function saveJson(key: string, value: unknown): void {
	try {
		window.localStorage.setItem(key, JSON.stringify(value));
	} catch {
		// 保存できない環境では記録だけ諦める（画面は動く）
	}
}

function formatSeconds(total: number): string {
	const m = Math.floor(total / 60);
	const s = total % 60;
	return `${m}:${String(s).padStart(2, "0")}`;
}

/** 今日の食事記録から簡易ガイドのアドバイスを作る。数値は出さない。 */
export function mealAdvice(categories: MealCategory[]): string[] {
	const has = (c: MealCategory): boolean => categories.includes(c);
	const advice: string[] = [];
	if (categories.length === 0) return advice; // 記録がなければアドバイスなし
	const onlySnack = categories.length > 0 && categories.every((c) => c === "間食・甘いもの");
	if (onlySnack) {
		advice.push("今日は間食だけの記録です。甘いものは食後にして、量を決めると続けやすいですよ。次の食事では主食＋たんぱく質を1品足してみましょう。");
		return advice;
	}
	if (!has("主菜（たんぱく質）")) {
		advice.push("たんぱく質の記録がありません。卵・豆腐・魚・肉などを1品足すと◎。産後の体づくりにも大切です。");
	}
	if (!has("副菜（野菜）") && !has("汁物")) {
		advice.push("野菜の記録がありません。サラダや具だくさん汁を1品足すと、満足感もアップします。");
	}
	if (!has("主食")) {
		advice.push("主食の記録がありません。ごはんやパンなど、エネルギーになる主食も適量とりましょう。");
	}
	if (has("主食") && has("主菜（たんぱく質）") && has("副菜（野菜）")) {
		advice.push("主食・たんぱく質・野菜がそろっていてバランス◎です。この調子で続けましょう！");
	}
	if (has("汁物")) {
		advice.push("汁物があると水分と野菜がとりやすくて◎。具だくさんにするとさらに満足感アップです。");
	}
	if (has("間食・甘いもの")) {
		advice.push("甘いものを食べた日は、食後に楽しんで量を決めると続けやすいですよ。");
	}
	return advice;
}

export function mountDiet(root: HTMLElement): () => void {
	root.innerHTML = MARKUP;
	const style = document.createElement("style");
	style.textContent = CSS;
	root.appendChild(style);

	const $ = <T extends HTMLElement>(id: string): T | null => root.querySelector<T>(`#${id}`);
	const concernsEl = $("concerns") as HTMLDivElement | null;
	const weekdaysEl = $("weekdays") as HTMLDivElement | null;
	const menuTitleEl = $("menu-title") as HTMLElement | null;
	const menuTotalEl = $("menu-total") as HTMLElement | null;
	const stepsEl = $("steps") as HTMLOListElement | null;
	const timerEl = $("timer") as HTMLDivElement | null;
	const timerStepEl = $("timer-step") as HTMLElement | null;
	const timerCountEl = $("timer-count") as HTMLElement | null;
	const timerBarEl = $("timer-bar") as HTMLElement | null;
	const timerTotalEl = $("timer-total") as HTMLElement | null;
	const startBtn = $("start-btn") as HTMLButtonElement | null;
	const pauseBtn = $("pause-btn") as HTMLButtonElement | null;
	const nextBtn = $("next-btn") as HTMLButtonElement | null;
	const stopBtn = $("stop-btn") as HTMLButtonElement | null;
	const doneEl = $("done") as HTMLDivElement | null;
	const doneNoteEl = $("done-note") as HTMLElement | null;
	const calGridEl = $("cal-grid") as HTMLDivElement | null;
	const calTitleEl = $("cal-title") as HTMLElement | null;
	const calCountEl = $("cal-count") as HTMLElement | null;
	const calSelectedEl = $("cal-selected") as HTMLDivElement | null;
	const calSelectedDateEl = $("cal-selected-date") as HTMLElement | null;
	const calSelectedStatusEl = $("cal-selected-status") as HTMLElement | null;
	const mealInput = $("meal-input") as HTMLInputElement | null;
	const mealChipsEl = $("meal-chips") as HTMLDivElement | null;
	const mealAddBtn = $("meal-add") as HTMLButtonElement | null;
	const mealErrorEl = $("meal-error") as HTMLElement | null;
	const mealListEl = $("meal-list") as HTMLUListElement | null;
	const mealEmptyEl = $("meal-empty") as HTMLElement | null;
	const mealAdviceEl = $("meal-advice") as HTMLDivElement | null;
	const mealAdviceListEl = $("meal-advice-list") as HTMLUListElement | null;

	let destroyed = false;
	let timerId: number | null = null;

	const destroy = (): void => {
		destroyed = true;
		stopTimer();
		root.innerHTML = "";
	};

	if (
		!concernsEl || !weekdaysEl || !menuTitleEl || !menuTotalEl || !stepsEl ||
		!timerEl || !timerStepEl || !timerCountEl || !timerBarEl || !timerTotalEl ||
		!startBtn || !pauseBtn || !nextBtn || !stopBtn || !doneEl || !doneNoteEl ||
		!calGridEl || !calTitleEl || !calCountEl || !calSelectedEl ||
		!calSelectedDateEl || !calSelectedStatusEl ||
		!mealInput || !mealChipsEl || !mealAddBtn || !mealErrorEl ||
		!mealListEl || !mealEmptyEl || !mealAdviceEl || !mealAdviceListEl
	) {
		root.innerHTML = "";
		return destroy;
	}

	// ---------- 状態 ----------
	type LogMap = Record<string, LogKind>;
	interface MealEntry { text: string; category: MealCategory; }
	type MealMap = Record<string, MealEntry[]>;

	let log: LogMap = loadJson<LogMap>(DIET_LOG_KEY, {});
	let meals: MealMap = loadJson<MealMap>(DIET_MEAL_KEY, {});
	const savedConcern = loadJson<string>(DIET_CONCERN_KEY, "");
	let concern: Concern = CONCERNS.find((c) => c.id === savedConcern) ?? CONCERNS[0];
	let viewWeekday = new Date().getDay(); // プレビューする曜日（初期値＝今日）
	let calYear = new Date().getFullYear();
	let calMonth = new Date().getMonth(); // 0始まり
	let selectedDate: string | null = null;
	let selectedMealCategory: MealCategory | null = null;

	// ルーティン実行状態
	let running = false;
	let paused = false;
	let stepIndex = 0;
	let stepRemaining = 0;

	function stopTimer(): void {
		if (timerId !== null) {
			window.clearInterval(timerId);
			timerId = null;
		}
	}

	// ---------- タブ ----------
	const tabs = [...root.querySelectorAll<HTMLButtonElement>(".pg-diet--tab")];
	const panels = [...root.querySelectorAll<HTMLElement>("[data-panel]")];
	for (const tab of tabs) {
		tab.addEventListener("click", () => {
			const name = tab.dataset.tab;
			for (const t of tabs) t.setAttribute("aria-selected", t === tab ? "true" : "false");
			for (const p of panels) p.hidden = p.dataset.panel !== name;
			if (name === "calendar") renderCalendar();
			if (name === "meal") renderMeals();
		});
	}

	// ---------- 悩み選択・曜日メニュー ----------
	function currentMenu(): DayMenu {
		return concern.menus[viewWeekday];
	}

	function renderConcerns(): void {
		concernsEl!.innerHTML = "";
		for (const c of CONCERNS) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "pg-diet--concern";
			btn.setAttribute("aria-pressed", c.id === concern.id ? "true" : "false");
			const label = document.createElement("span");
			label.textContent = `${c.emoji} ${c.label}`;
			const desc = document.createElement("small");
			desc.textContent = c.desc;
			btn.append(label, desc);
			btn.addEventListener("click", () => {
				if (running) return; // 実行中は悩みを変えられない
				concern = c;
				saveJson(DIET_CONCERN_KEY, c.id);
				renderConcerns();
				renderMenu();
			});
			concernsEl!.appendChild(btn);
		}
	}

	function renderWeekdays(): void {
		weekdaysEl!.innerHTML = "";
		const today = new Date().getDay();
		WEEKDAYS.forEach((w, i) => {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "pg-diet--weekday";
			btn.textContent = w;
			btn.title = `${w}曜日${i === today ? "（今日）" : ""}`;
			btn.setAttribute("aria-pressed", i === viewWeekday ? "true" : "false");
			btn.addEventListener("click", () => {
				if (running) return;
				viewWeekday = i;
				renderWeekdays();
				renderMenu();
			});
			weekdaysEl!.appendChild(btn);
		});
	}

	function renderMenu(): void {
		const menu = currentMenu();
		const total = menu.steps.reduce((a, s) => a + s.seconds, 0);
		menuTitleEl!.textContent = `${concern.label}・${WEEKDAYS[viewWeekday]}曜日「${menu.title}」`;
		menuTotalEl!.textContent = `全${menu.steps.length}ステップ・約${Math.round(total / 60)}分`;
		stepsEl!.innerHTML = "";
		menu.steps.forEach((s, i) => {
			const li = document.createElement("li");
			if (running && i < stepIndex) li.classList.add("pg-diet--done-step");
			if (running && i === stepIndex) li.classList.add("pg-diet--current-step");
			const num = document.createElement("span");
			num.className = "pg-diet--step-num";
			num.textContent = String(i + 1);
			const body = document.createElement("span");
			const name = document.createElement("span");
			name.textContent = s.name;
			const tip = document.createElement("span");
			tip.className = "pg-diet--tip";
			tip.textContent = ` — ${s.tip}`;
			body.append(name, tip);
			const sec = document.createElement("span");
			sec.className = "pg-diet--step-sec";
			sec.textContent = `${s.seconds}秒`;
			li.append(num, body, sec);
			stepsEl!.appendChild(li);
		});
	}

	// ---------- ルーティン（タイマー） ----------
	function totalRemaining(): number {
		const menu = currentMenu();
		let total = stepRemaining;
		for (let i = stepIndex + 1; i < menu.steps.length; i++) total += menu.steps[i].seconds;
		return total;
	}

	function renderTimer(): void {
		const menu = currentMenu();
		const step = menu.steps[stepIndex];
		if (!step) return;
		timerStepEl!.textContent = `ステップ ${stepIndex + 1} / ${menu.steps.length}：${step.name}`;
		timerCountEl!.textContent = formatSeconds(stepRemaining);
		const total = menu.steps.reduce((a, s) => a + s.seconds, 0);
		const elapsed = total - totalRemaining();
		timerBarEl!.style.width = `${Math.min(100, Math.round((elapsed / total) * 100))}%`;
		timerTotalEl!.textContent = `残り ${formatSeconds(totalRemaining())}（全${formatSeconds(total)}）・${step.tip}`;
	}

	function finishRoutine(): void {
		stopTimer();
		running = false;
		timerEl!.hidden = true;
		pauseBtn!.hidden = true;
		nextBtn!.hidden = true;
		stopBtn!.hidden = true;
		startBtn!.hidden = false;
		startBtn!.textContent = "もう一度やる";
		doneEl!.hidden = false;
		// 完了を今日の記録に自動でつける
		const today = dateKey(new Date());
		log[today] = "routine";
		saveJson(DIET_LOG_KEY, log);
		doneNoteEl!.textContent = `今日（${new Date().getMonth() + 1}月${new Date().getDate()}日）のカレンダーに「5分メニュー完了」を記録しました。`;
		renderMenu();
		renderCalendar();
	}

	function advanceStep(): void {
		const menu = currentMenu();
		stepIndex++;
		if (stepIndex >= menu.steps.length) {
			finishRoutine();
			return;
		}
		stepRemaining = menu.steps[stepIndex].seconds;
		renderMenu();
		renderTimer();
	}

	function startRoutine(): void {
		const menu = currentMenu();
		running = true;
		paused = false;
		stepIndex = 0;
		stepRemaining = menu.steps[0].seconds;
		doneEl!.hidden = true;
		timerEl!.hidden = false;
		startBtn!.hidden = true;
		pauseBtn!.hidden = false;
		nextBtn!.hidden = false;
		stopBtn!.hidden = false;
		pauseBtn!.textContent = "一時停止";
		renderMenu();
		renderTimer();
		stopTimer();
		timerId = window.setInterval(() => {
			if (destroyed || paused) return;
			stepRemaining--;
			if (stepRemaining <= 0) {
				advanceStep();
				return;
			}
			renderTimer();
		}, 1000);
	}

	startBtn.addEventListener("click", startRoutine);
	pauseBtn.addEventListener("click", () => {
		paused = !paused;
		pauseBtn!.textContent = paused ? "再開する" : "一時停止";
	});
	nextBtn.addEventListener("click", () => {
		if (!running) return;
		advanceStep();
	});
	stopBtn.addEventListener("click", () => {
		stopTimer();
		running = false;
		timerEl!.hidden = true;
		pauseBtn!.hidden = true;
		nextBtn!.hidden = true;
		stopBtn!.hidden = true;
		startBtn!.hidden = false;
		startBtn!.textContent = "5分ルーティンをはじめる";
		renderMenu();
	});

	// ---------- カレンダー ----------
	function renderCalendar(): void {
		const first = new Date(calYear, calMonth, 1);
		const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
		const startDow = first.getDay();
		calTitleEl!.textContent = `${calYear}年${calMonth + 1}月`;
		calGridEl!.innerHTML = "";
		for (const w of WEEKDAYS) {
			const dow = document.createElement("div");
			dow.className = "pg-diet--cal-dow";
			dow.textContent = w;
			calGridEl!.appendChild(dow);
		}
		for (let i = 0; i < startDow; i++) {
			const empty = document.createElement("div");
			empty.className = "pg-diet--cal-day pg-diet--cal-day--empty";
			calGridEl!.appendChild(empty);
		}
		const todayKey = dateKey(new Date());
		let monthCount = 0;
		for (let d = 1; d <= daysInMonth; d++) {
			const key = dateKey(new Date(calYear, calMonth, d));
			const kind = log[key];
			if (kind) monthCount++;
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "pg-diet--cal-day";
			btn.textContent = String(d);
			if (key === todayKey) btn.classList.add("pg-diet--cal-day--today");
			if (key === selectedDate) btn.classList.add("pg-diet--cal-day--selected");
			if (kind === "routine") btn.classList.add("pg-diet--cal-day--routine");
			if (kind === "other") btn.classList.add("pg-diet--cal-day--other");
			btn.setAttribute("aria-label", `${calMonth + 1}月${d}日${kind === "routine" ? "（5分メニュー完了）" : kind === "other" ? "（ほかのメニュー）" : ""}`);
			btn.addEventListener("click", () => {
				selectedDate = key;
				renderCalendar();
			});
			calGridEl!.appendChild(btn);
		}
		calCountEl!.textContent = `${monthCount}日`;
		if (selectedDate) {
			const sel = new Date(`${selectedDate}T00:00:00`);
			// 日付表示はローカルで組み立てる（タイムゾーンずれ防止）
			const parts = selectedDate.split("-");
			calSelectedEl!.hidden = false;
			calSelectedDateEl!.textContent = `${Number(parts[1])}月${Number(parts[2])}日`;
			const kind = log[selectedDate];
			calSelectedStatusEl!.textContent =
				kind === "routine" ? "記録済み：5分メニュー完了 ●" :
				kind === "other" ? "記録済み：ほかのメニュー ▲" :
				"まだ記録がありません。";
			void sel;
		} else {
			calSelectedEl!.hidden = true;
		}
	}

	const prevBtn = $("cal-prev") as HTMLButtonElement | null;
	const nextCalBtn = $("cal-next") as HTMLButtonElement | null;
	prevBtn?.addEventListener("click", () => {
		calMonth--;
		if (calMonth < 0) { calMonth = 11; calYear--; }
		renderCalendar();
	});
	nextCalBtn?.addEventListener("click", () => {
		calMonth++;
		if (calMonth > 11) { calMonth = 0; calYear++; }
		renderCalendar();
	});
	calSelectedEl.addEventListener("click", (e) => {
		const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-log]");
		if (!btn || !selectedDate) return;
		const kind = btn.dataset.log;
		if (kind === "clear") {
			delete log[selectedDate];
		} else if (kind === "routine" || kind === "other") {
			log[selectedDate] = kind;
		}
		saveJson(DIET_LOG_KEY, log);
		renderCalendar();
	});

	// ---------- 食事の記録 ----------
	function renderMealChips(): void {
		mealChipsEl!.innerHTML = "";
		for (const c of MEAL_CATEGORIES) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.className = "pg-diet--chip";
			btn.textContent = c;
			btn.setAttribute("aria-pressed", c === selectedMealCategory ? "true" : "false");
			btn.addEventListener("click", () => {
				selectedMealCategory = c;
				renderMealChips();
			});
			mealChipsEl!.appendChild(btn);
		}
	}

	function renderMeals(): void {
		const today = dateKey(new Date());
		const entries = meals[today] ?? [];
		mealListEl!.innerHTML = "";
		mealEmptyEl!.hidden = entries.length > 0;
		entries.forEach((entry, i) => {
			const li = document.createElement("li");
			const cat = document.createElement("span");
			cat.className = "pg-diet--meal-cat";
			cat.textContent = entry.category;
			const text = document.createElement("span");
			text.textContent = entry.text;
			const del = document.createElement("button");
			del.type = "button";
			del.className = "pg-diet--meal-del";
			del.textContent = "削除";
			del.setAttribute("aria-label", `${entry.text}を削除`);
			del.addEventListener("click", () => {
				const list = meals[today] ?? [];
				list.splice(i, 1);
				meals[today] = list;
				saveJson(DIET_MEAL_KEY, meals);
				renderMeals();
			});
			li.append(cat, text, del);
			mealListEl!.appendChild(li);
		});
		const cats = entries.map((e) => e.category);
		const advice = mealAdvice(cats);
		mealAdviceEl!.hidden = advice.length === 0;
		mealAdviceListEl!.innerHTML = "";
		for (const a of advice) {
			const li = document.createElement("li");
			li.textContent = a;
			mealAdviceListEl!.appendChild(li);
		}
	}

	mealAddBtn.addEventListener("click", () => {
		const text = mealInput!.value.trim();
		if (!text || !selectedMealCategory) {
			mealErrorEl!.hidden = false;
			return;
		}
		mealErrorEl!.hidden = true;
		const today = dateKey(new Date());
		const list = meals[today] ?? [];
		list.push({ text, category: selectedMealCategory });
		meals[today] = list;
		saveJson(DIET_MEAL_KEY, meals);
		mealInput!.value = "";
		selectedMealCategory = null;
		renderMealChips();
		renderMeals();
	});
	mealInput.addEventListener("keydown", (e) => {
		if (e.key === "Enter") {
			e.preventDefault();
			mealAddBtn.click();
		}
	});

	// ---------- 初期描画 ----------
	renderConcerns();
	renderWeekdays();
	renderMenu();
	renderCalendar();
	renderMealChips();
	renderMeals();

	return destroy;
}
