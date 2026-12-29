import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { expect, test } from "vitest";

test("migration enforces private, per-runner activities and accepts GPS geometry", async () => {
  const db = new PGlite({ extensions: { postgis } });
  try {
    const alice = "00000000-0000-0000-0000-000000000001";
    const bob = "00000000-0000-0000-0000-000000000002";
    await db.exec(`create role authenticated; create role anon;
create schema auth;
create table auth.users(id uuid primary key);
insert into auth.users values ('${alice}'),('${bob}');
create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.runner')::uuid $$;
grant usage on schema auth to authenticated;`);
    await db.exec(
      readFileSync("supabase/migrations/20261229000100_activities.sql", "utf8"),
    );
    await db.exec(`set role authenticated; set test.runner='${alice}'`);
    const insert = `insert into public.activities(started_at,elapsed_ms,distance_m,source,segments,route)
values('2026-12-01T10:00:00Z',300000,1000,'gpx','[[{},{}]]','{"type":"MultiLineString","coordinates":[[[106,-6],[106.009,-6]]]}') returning elapsed_pace_s_per_km`;
    expect((await db.query(insert)).rows).toEqual([
      { elapsed_pace_s_per_km: 300 },
    ]);
    await expect(db.query(insert)).rejects.toMatchObject({ code: "23505" });
    await db.exec(`set test.runner='${bob}'`);
    expect((await db.query("select * from public.activities")).rows).toEqual(
      [],
    );
    expect((await db.query("delete from public.activities")).affectedRows).toBe(
      0,
    );
    await db.query(insert);
    await db.exec("reset role; set role anon");
    await expect(
      db.query("select * from public.activities"),
    ).rejects.toMatchObject({ code: "42501" });
  } finally {
    await db.close();
  }
}, 60000);
