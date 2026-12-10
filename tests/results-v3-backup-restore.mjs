import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const [dataPath,schemaPath]=process.argv.slice(2);
if(!dataPath||!schemaPath)throw new Error('Usage: node tests/results-v3-backup-restore.mjs DATA_SNAPSHOT SCHEMA_SNAPSHOT');
const data=JSON.parse(fs.readFileSync(dataPath,'utf8')),schema=JSON.parse(fs.readFileSync(schemaPath,'utf8'));
const db=new PGlite();await db.exec('create schema gt_private');
for(const table of schema){
 await db.exec(table.ddl);
 const rows=data.tables[table.name];
 assert.ok(Array.isArray(rows));
 await db.query(`insert into ${table.name} select * from jsonb_populate_recordset(null::${table.name},$1::jsonb)`,[JSON.stringify(rows)]);
 const restored=(await db.query(`select coalesce(jsonb_agg(t),'[]'::jsonb) rows from ${table.name} t`)).rows[0].rows;
 // Compare every cell as PostgreSQL JSONB, independent of object key ordering.
 const result=await db.query('select (select jsonb_agg(x order by x) from jsonb_array_elements($1::jsonb)x) is not distinct from (select jsonb_agg(x order by x) from jsonb_array_elements($2::jsonb)x) equal',[JSON.stringify(rows),JSON.stringify(restored)]);
 assert.equal(result.rows[0].equal,true,table.name+' restored cells differ');
 console.log(table.name+': restored and verified '+rows.length+' rows');
}
await db.close();
