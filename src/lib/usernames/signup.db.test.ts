import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { openMemoryPglite } from '../providers/db/pglite.ts';

const migration = (name: string) => readFile(`migrations/${name}`, 'utf8');

async function setup() {
  const pg = await openMemoryPglite();
  await pg.waitReady;
  for (const name of ['0001_auth.sql', '0002_looks.sql', '0004_studio.sql', '0007_houses_admin.sql', '0008_profile_details.sql']) await pg.exec(await migration(name));
  // Existing accounts from before the decision: one with a username, one without a profile.
  await pg.exec(`insert into "user" (id,name,email,"emailVerified","createdAt","updatedAt") values
      ('old-with','Old With','old-with@x.co',false,now(),now()), ('old-without','Old Without','old-without@x.co',false,now(),now());
    insert into profiles (user_id,display_name,handle) values ('old-with','Old With','oldwith');`);
  await pg.transaction(async (tx) => tx.exec(await migration('0019_usernames.sql')));
  await pg.transaction(async (tx) => tx.exec(await migration('0021_username_signup.sql')));
  return pg;
}

async function failure(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return 'ok';
}

test('existing accounts are never marked for onboarding', async () => {
  const pg = await setup();
  try {
    const rows = await pg.query(`select * from username_onboarding`);
    assert.equal(rows.rows.length, 0);
    // Existing user without a username keeps the publish/share fallback (a default is allowed).
    await pg.query(`select username_save_profile('old-without','Old Without',null,null,null)`);
    const made = await pg.query<{ handle: string }>(`select handle from profiles where user_id='old-without'`);
    assert.equal(made.rows[0]?.handle, 'oldwithout');
  } finally {
    await pg.close();
  }
});

test('email sign-up reservation: valid, invalid, reserved, House, taken, case-insensitive', async () => {
  const pg = await setup();
  try {
    const reserve = (name: string | null, email: string) => pg.query(`select username_reserve_signup($1,$2) as name`, [name, email]);
    assert.match(await failure(reserve(null, 'a@x.co')), /username_required/);
    assert.match(await failure(reserve('', 'a@x.co')), /username_required/);
    assert.match(await failure(reserve('a--b', 'a@x.co')), /username_invalid/);
    assert.match(await failure(reserve('ab', 'a@x.co')), /username_invalid/);
    assert.match(await failure(reserve('looks', 'a@x.co')), /username_invalid/);
    assert.match(await failure(reserve('l.o.o.k.s', 'a@x.co')), /username_invalid/);
    assert.match(await failure(reserve('fuckface', 'a@x.co')), /username_invalid/);
    assert.match(await failure(reserve('ateliernoir', 'a@x.co')), /username_taken/);
    assert.match(await failure(reserve('OldWith', 'a@x.co')), /username_taken/);
    assert.match(await failure(reserve('old.with', 'a@x.co')), /username_taken/);
    const ok = await reserve('@Nadia', 'Nadia@x.co');
    assert.equal((ok.rows[0] as { name: string }).name, 'nadia');
    // Someone else cannot take a live reservation; the same email can retake it.
    assert.match(await failure(reserve('nadia', 'other@x.co')), /username_taken/);
    assert.equal(await failure(reserve('nadia', 'nadia@x.co')), 'ok');
    // A lapsed reservation (failed sign-up) frees the name.
    await pg.query(`update username_namespace set expires_at = now() - interval '1 minute' where key='nadia'`);
    assert.equal(await failure(reserve('nadia', 'other@x.co')), 'ok');
  } finally {
    await pg.close();
  }
});

test('parallel same-name reservations have exactly one winner', async () => {
  const pg = await setup();
  try {
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, (_, i) => pg.query(`select username_reserve_signup('samename', $1)`, [`race${i}@x.co`])),
    );
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.ok(results.filter((r) => r.status === 'rejected').every((r) => /username_taken/.test(String((r as PromiseRejectedResult).reason))));
  } finally {
    await pg.close();
  }
});

test('claim turns the reservation into the new profile', async () => {
  const pg = await setup();
  try {
    await pg.query(`select username_reserve_signup('elena', 'elena@x.co')`);
    await pg.exec(`insert into "user" (id,name,email,"emailVerified","createdAt","updatedAt") values ('new-email','Elena','elena@x.co',false,now(),now())`);
    await pg.query(`select username_claim_signup('new-email','Elena','elena','elena@x.co','Berlin')`);
    const row = await pg.query<{ handle: string; city: string }>(`select handle, city from profiles where user_id='new-email'`);
    assert.deepEqual(row.rows[0], { handle: 'elena', city: 'Berlin' });
    const ns = await pg.query<{ kind: string; owner_id: string }>(`select kind, owner_id from username_namespace where key='elena'`);
    assert.deepEqual(ns.rows, [{ kind: 'profile', owner_id: 'new-email' }]);
  } finally {
    await pg.close();
  }
});

test('new OAuth account must choose: no auto handle, then one-time pick', async () => {
  const pg = await setup();
  try {
    await pg.exec(`insert into "user" (id,name,email,"emailVerified","createdAt","updatedAt") values ('new-google','Jonas Brandt','jonas@x.co',true,now(),now());
      insert into username_onboarding (user_id) values ('new-google');`);
    assert.match(await failure(pg.query(`select username_save_profile('new-google','Jonas Brandt',null,null,null)`)), /username_required/);
    assert.match(await failure(pg.query(`select username_save_profile('new-google','Jonas Brandt','looks',null,null)`)), /username_invalid/);
    assert.match(await failure(pg.query(`select username_save_profile('new-google','Jonas Brandt','oldwith',null,null)`)), /username_taken/);
    await pg.query(`select username_save_profile('new-google','Jonas Brandt','jonas.b',null,null)`);
    const left = await pg.query(`select * from username_onboarding where user_id='new-google'`);
    assert.equal(left.rows.length, 0);
    const row = await pg.query<{ handle: string }>(`select handle from profiles where user_id='new-google'`);
    assert.equal(row.rows[0]?.handle, 'jonas.b');
  } finally {
    await pg.close();
  }
});
