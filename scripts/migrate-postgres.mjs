import pg from 'pg';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const connectionString=process.env.DATABASE_URL;
if(!connectionString){console.error('Set server-only DATABASE_URL before running db:migrate.');process.exit(1);}
const pool=new pg.Pool({connectionString,max:1,connectionTimeoutMillis:5000});
let client;
try{
  client=await pool.connect();await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock(210017)');
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY,checksum TEXT NOT NULL)');
  const directory=new URL('../migrations/postgres/',import.meta.url);
  for(const name of (await readdir(directory)).filter(name=>/^\d+.*\.sql$/.test(name)).sort()){
    const sql=await readFile(new URL(name,directory),'utf8'),checksum=createHash('sha256').update(sql).digest('hex');
    const {rows}=await client.query('SELECT checksum FROM schema_migrations WHERE name=$1',[name]);
    if(rows.length){if(rows[0].checksum!==checksum)throw new Error('Applied migration changed');continue;}
    await client.query(sql);await client.query('INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)',[name,checksum]);
    console.log(`Applied ${name}`);
  }
  await client.query('COMMIT');
}catch{
  if(client)try{await client.query('ROLLBACK');}catch{}
  console.error('Database migration failed; credentials and connection details are not logged.');process.exitCode=1;
}finally{client?.release();await pool.end();}
