import handler, {
	createScheduledHandler,
	EmDashRoom,
	EmDashRoomSite,
	PluginBridge,
} from "@emdash-cms/cloudflare/worker";

export { EmDashRoom, EmDashRoomSite, PluginBridge };

// --- アクセス解析（自前・軽量） ---
// POST /api/visit  … ページビューを1件記録（Base.astroのビーコンから）
// GET  /api/stats  … 集計JSON（合計・今日・直近7日/30日・パス別・参照元別）
// 個人を特定する情報は保存しない（IP・Cookieなし。日付・パス・参照元ホストのみ）。

interface VisitEnv {
	DB?: D1Database;
}

const BOT_UA =
	/bot|crawler|spider|slurp|bingpreview|facebookexternalhit|headless|lighthouse|pingdom|uptimerobot/i;

function jstDay(date = new Date()): string {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Tokyo",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(date);
}

async function ensureTable(db: D1Database): Promise<void> {
	await db
		.prepare(
			"CREATE TABLE IF NOT EXISTS park_visits (id INTEGER PRIMARY KEY AUTOINCREMENT, day TEXT NOT NULL, path TEXT NOT NULL, ref_host TEXT NOT NULL DEFAULT '')",
		)
		.run();
}

async function recordVisit(request: Request, env: VisitEnv): Promise<Response> {
	if (!env.DB) return new Response(null, { status: 204 });
	const ua = request.headers.get("user-agent") ?? "";
	if (BOT_UA.test(ua)) return new Response(null, { status: 204 });
	let path = "/";
	let refHost = "";
	try {
		const body = (await request.json()) as { path?: unknown; ref?: unknown };
		if (typeof body.path === "string" && body.path.startsWith("/")) {
			path = body.path.slice(0, 200);
		}
		if (typeof body.ref === "string" && body.ref) {
			refHost = new URL(body.ref).hostname.slice(0, 100);
		}
	} catch {
		// 本文が読めなくてもトップ扱いで記録する
	}
	// 管理画面などは数えない
	if (path.startsWith("/_emdash") || path.startsWith("/api/")) {
		return new Response(null, { status: 204 });
	}
	try {
		await ensureTable(env.DB);
		await env.DB.prepare(
			"INSERT INTO park_visits (day, path, ref_host) VALUES (?, ?, ?)",
		)
			.bind(jstDay(), path, refHost)
			.run();
	} catch {
		// 記録失敗でページ表示を壊さない
	}
	return new Response(null, { status: 204 });
}

async function visitStats(env: VisitEnv): Promise<Response> {
	if (!env.DB) {
		return Response.json({ error: "DB binding missing" }, { status: 500 });
	}
	await ensureTable(env.DB);
	const today = jstDay();
	const dayAgo = (n: number) => jstDay(new Date(Date.now() - n * 86400000));
	const one = async (sql: string, ...binds: string[]) =>
		((await env.DB!.prepare(sql)
			.bind(...binds)
			.first<{ n: number }>())?.n ?? 0) as number;
	const [total, todayCount, last7, last30] = await Promise.all([
		one("SELECT COUNT(*) AS n FROM park_visits"),
		one("SELECT COUNT(*) AS n FROM park_visits WHERE day = ?", today),
		one("SELECT COUNT(*) AS n FROM park_visits WHERE day >= ?", dayAgo(6)),
		one("SELECT COUNT(*) AS n FROM park_visits WHERE day >= ?", dayAgo(29)),
	]);
	const byDay = (
		await env.DB.prepare(
			"SELECT day, COUNT(*) AS n FROM park_visits WHERE day >= ? GROUP BY day ORDER BY day",
		)
			.bind(dayAgo(29))
			.all()
	).results;
	const byPath = (
		await env.DB.prepare(
			"SELECT path, COUNT(*) AS n FROM park_visits GROUP BY path ORDER BY n DESC LIMIT 20",
		).all()
	).results;
	const byRef = (
		await env.DB.prepare(
			"SELECT ref_host, COUNT(*) AS n FROM park_visits GROUP BY ref_host ORDER BY n DESC LIMIT 20",
		).all()
	).results;
	return Response.json(
		{
			generated_at_jst: new Date().toLocaleString("ja-JP", {
				timeZone: "Asia/Tokyo",
			}),
			total,
			today: todayCount,
			last7days: last7,
			last30days: last30,
			by_day: byDay,
			by_path: byPath,
			by_referrer_host: byRef,
		},
		{ headers: { "cache-control": "no-store" } },
	);
}

export default {
	...handler,
	async fetch(request: Request, env: VisitEnv, ctx: ExecutionContext) {
		const url = new URL(request.url);
		if (url.pathname === "/api/visit" && request.method === "POST") {
			return recordVisit(request, env);
		}
		if (url.pathname === "/api/stats" && request.method === "GET") {
			return visitStats(env);
		}
		return handler.fetch(request, env as never, ctx);
	},
	scheduled: createScheduledHandler(),
} satisfies ExportedHandler;
