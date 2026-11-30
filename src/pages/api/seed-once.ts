import { applySeed } from "emdash";
import { createDialect } from "@emdash-cms/cloudflare/db/d1";
import { Kysely, sql } from "kysely";
import seed from "../../../seed/seed.json";

// ONE-TIME USE ONLY. Delete this file (and redeploy) right after the
// production D1 has been seeded. It exists because `emdash seed` only
// targets a local database file, and the production D1 never received the
// seed's content rows (migration 089 marked emdash:seed_complete=true as
// soon as collections existed, so the runtime auto-seed never ran).
// The token is single-purpose and useless once this route is removed.
const SEED_TOKEN = "4da95674ea0cc6782efc03e2064cca13";

const COLLECTIONS = ["posts", "pages", "note_articles"];

export async function GET({ url }: { url: URL }) {
	if (url.searchParams.get("token") !== SEED_TOKEN) {
		return new Response("Not found", { status: 404 });
	}

	const db = new Kysely<any>({ dialect: createDialect({ binding: "DB" }) });
	try {
		const count = async () => {
			const r = await sql<{ n: number }>`SELECT COUNT(*) as n FROM ec_note_articles WHERE deleted_at IS NULL`.execute(db);
			return Number(r.rows[0]?.n ?? 0);
		};
		const before = await count();

		// The ec_* AFTER INSERT triggers abort unless a media-usage capture
		// row exists with capture_state='active' for the collection. Make
		// sure it exists (using the production collection id) before seeding.
		for (const slug of COLLECTIONS) {
			const col = await sql<{ id: string }>`SELECT id FROM _emdash_collections WHERE slug = ${slug}`.execute(db);
			const collectionId = col.rows[0]?.id;
			if (!collectionId) continue;
			await sql`
				INSERT INTO _emdash_media_usage_index_status
					(adapter_id, scope_type, scope_key, status, schema_version, collection_id, change_epoch, capture_state)
				VALUES ('content-media', 'collection', ${slug}, 'stale', 1, ${collectionId}, 0, 'active')
				ON CONFLICT(adapter_id, scope_type, scope_key) DO UPDATE SET capture_state = 'active'
			`.execute(db);
		}

		// Same marker the CLI seed command sets (already true on prod).
		await sql`
			INSERT INTO options (name, value) VALUES ('emdash:seed_complete', 'true')
			ON CONFLICT(name) DO UPDATE SET value = 'true'
		`.execute(db);

		const result = await applySeed(db, seed as any, {
			includeContent: true,
			onConflict: "skip",
			skipMediaDownload: true,
		});

		const after = await count();
		return Response.json({
			ok: true,
			before,
			after,
			content: result.content,
			collections: result.collections,
			bylines: result.bylines,
		});
	} catch (error) {
		return Response.json(
			{ ok: false, error: error instanceof Error ? error.message : String(error) },
			{ status: 500 },
		);
	} finally {
		await db.destroy();
	}
}
