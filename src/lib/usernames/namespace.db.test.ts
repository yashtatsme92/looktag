import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { openMemoryPglite } from '../providers/db/pglite.ts';
import { SEED_LABELS } from '../labels/seed.ts';

const migration = (name: string) => readFile(`migrations/${name}`, 'utf8');
test('migration, atomic claims, holds, cooldown, admin and House protection', async () => {
  const pg = await openMemoryPglite();
  await pg.waitReady;
  try {
    for (const name of ['0001_auth.sql', '0002_looks.sql', '0004_studio.sql', '0007_houses_admin.sql', '0008_profile_details.sql']) await pg.exec(await migration(name));
    await pg.exec(`insert into fashion_labels (id,name,handle,created_at) values ('house','House','housebrand',1);
      insert into profiles (user_id,display_name,handle) values ('house','House','housebrand'), ('collision','House Brand','HouseBrand'), ('invalid','Ada','a--b'), ('other','Ada','ada'), ('case','Case','CaseName'), ('seed-conflict','Atelier Noir','ateliernoir'), ('new-seed-conflict','Stein Binder','steinbinder');`);
    await pg.transaction(async tx => tx.exec(await migration('0019_usernames.sql')));
    const profiles = await pg.query<{user_id:string;handle:string;username_notice:boolean}>(`select user_id,handle,username_notice from profiles order by user_id`);
    const map = Object.fromEntries(profiles.rows.map(row => [row.user_id,row]));
    assert.equal(map.house.handle, 'housebrand');
    assert.equal(map.collision.handle, 'housebrand2');
    assert.equal(map.invalid.handle, 'ada2');
    assert.equal(map.other.handle, 'ada');
    assert.equal(map.case.handle, 'casename');
    assert.equal(map['seed-conflict'].handle, 'ateliernoir2');
    assert.equal(map['new-seed-conflict'].handle, 'steinbinder2');
    assert.equal(map.collision.username_notice, true);
    const audit = await pg.query<{old_handle:string;reason:string}>(`select old_handle,reason from username_audit order by old_handle`);
    assert.deepEqual(audit.rows, [{old_handle:'HouseBrand',reason:'conflict'},{old_handle:'a--b',reason:'invalid'},{old_handle:'ateliernoir',reason:'conflict'},{old_handle:'steinbinder',reason:'conflict'}]);
    const seeded = await pg.query<{owner_id:string;handle:string}>(`select owner_id,handle from username_namespace where kind='house'`);
    for (const house of SEED_LABELS) {
      assert.ok(seeded.rows.some(row => row.owner_id === house.id && row.handle === house.handle));
    }
    await pg.query(`insert into fashion_labels (id,name,handle,created_at) values ('label-atelier-noir','Atelier Noir','ateliernoir',1)`);
    const houseConflict = await pg.query<{user_id:string}>(`
      select p.user_id from username_redirects r
      join profiles p on p.user_id=r.user_id
      where r.old_handle='housebrand' and (r.expires_at is null or r.expires_at > now())
        and not exists (
          select 1 from profiles current_profile where lower(current_profile.handle)='housebrand'
          and current_profile.user_id not in (select id from fashion_labels)
        )
    `);
    assert.equal(houseConflict.rows[0]?.user_id, 'collision');
    const migrationHolds = await pg.query<{days:number}>(`select extract(day from (expires_at-created_at))::int as days from username_audit where action='reassignment'`);
    assert.ok(migrationHolds.rows.every(row => row.days === 90));
    await pg.query(`select username_save_profile('email','x@y.example',null,null,null)`);
    assert.equal((await pg.query<{handle:string}>(`select handle from profiles where user_id='email'`)).rows[0].handle, 'creator2');
    await assert.rejects(pg.query(`select username_save_profile('new','Name','ADA',null,null)`), /username_taken/);
    await assert.rejects(pg.query(`select username_save_profile('new','Name','a.d.a',null,null)`), /username_taken/);
    await assert.rejects(pg.query(`insert into fashion_labels(id,name,handle,created_at) values('h2','House','ada',1)`), /username_taken/);
    await pg.query(`select username_save_profile('other','Ada','newname',null,null)`);
    await assert.rejects(pg.query(`select username_save_profile('other','Ada','another',null,null)`), /username_cooldown/);
    await assert.rejects(pg.query(`select username_save_profile('new','Name','ada',null,null)`), /username_taken/);
    await pg.query(`select username_admin_settings('admin',null,0)`);
    await pg.query(`select username_save_profile('other','Ada','another',null,null)`);
    const redirects = await pg.query<{old_handle:string;expires_at:Date|null}>(`select old_handle,expires_at from username_redirects where old_handle in ('ada','newname') order by old_handle`);
    assert.ok(redirects.rows[0].expires_at);
    assert.equal(redirects.rows[1].expires_at, null);
    await pg.query(`select username_admin_release('admin','ada')`);
    await pg.query(`select username_save_profile('new','Name','ada',null,null)`);
    await pg.query(`select username_admin_settings('admin',null,30)`);
    await pg.query(`select username_force_rename('new','admin')`);
    assert.equal((await pg.query<{username_notice:boolean}>(`select username_notice from profiles where user_id='new'`)).rows[0].username_notice,true);
    const forced = await pg.query<{old_handle:string;new_handle:string;actor_id:string}>(`select old_handle,new_handle,actor_id from username_audit where action='force_rename' and user_id='new'`);
    assert.equal(forced.rows.length,1);
    assert.notEqual(forced.rows[0].old_handle,forced.rows[0].new_handle);
    assert.equal(forced.rows[0].actor_id,'admin');
    await pg.query(`select username_save_profile('new','Name','replacement',null,null)`);
    await assert.rejects(pg.query(`select username_save_profile('new','Name','replacement2',null,null)`), /username_cooldown/);
    await pg.query(`select username_admin_reserve('admin','ada',true)`);
    await assert.rejects(pg.query(`select username_admin_reserve('admin','admin',false)`), /username_locked_or_missing/);
    await pg.query(`delete from profiles where user_id='other'`);
    assert.equal((await pg.query<{user_id:string|null}>(`select user_id from username_redirects where old_handle='another'`)).rows[0].user_id,null);
    await assert.rejects(pg.query(`select username_save_profile('third','Name','another',null,null)`), /username_taken/);
    await pg.query(`insert into "user" (id,name,email,"emailVerified") values ('deleted','Deleted','deleted@example.test',true)`);
    await pg.query(`select username_save_profile('deleted','Deleted','deletedname',null,null)`);
    await pg.query(`insert into looks (id,user_id,title,caption,creator_name,image_src,moods_json,tags_json,pin_count,compared_count,retailer_count,published,created_at,updated_at) values ('deleted-look','deleted','Look','','Deleted','','[]','[]',0,0,0,true,1,1)`);
    await pg.query(`delete from "user" where id='deleted'`);
    assert.equal((await pg.query(`select * from profiles where user_id='deleted'`)).rows.length,0);
    assert.equal((await pg.query(`select * from looks where user_id='deleted'`)).rows.length,0);
    await assert.rejects(pg.query(`select username_save_profile('third','Name','deletedname',null,null)`), /username_taken/);
    const results = await Promise.allSettled([
      pg.query(`select username_save_profile('race1','Race','race.name',null,null)`),
      pg.query(`select username_save_profile('race2','Race','race_name',null,null)`),
    ]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length,1);
  } finally { await pg.close(); }
});
