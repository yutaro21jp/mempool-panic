import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Database, SqlValue, Statement } from '../server/db';

// Development/test bridge to the system SQLite CLI. Production uses PostgreSQL on Vercel.
// Values become hex literals on stdin, never shell text or string interpolation.
function literal(value: SqlValue): string {
  if (value === null) return 'NULL';
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new Error('Invalid SQL number'); return String(value); }
  return `CAST(X'${Buffer.from(value).toString('hex')}' AS TEXT)`;
}
class LocalStatement implements Statement {
  constructor(readonly db: LocalDatabase, readonly sql: string, readonly values: SqlValue[] = []) {}
  bind(...values: SqlValue[]) { return new LocalStatement(this.db,this.sql,values); }
  text() {
    let index = 0; const sql = this.sql.replace(/\?/g,()=>literal(this.values[index++]));
    if (index!==this.values.length) throw new Error('SQL parameter mismatch'); return sql;
  }
  async all<T>() { return { results: JSON.parse(await this.db.execute(this.text()) || '[]') as T[] }; }
  async first<T>() { return (await this.all<T>()).results[0] ?? null; }
  async run() { const rows = JSON.parse(await this.db.execute(`${this.text()}; SELECT changes() AS changes`) || '[]') as {changes:number}[]; return { meta:{changes:rows.at(-1)?.changes ?? 0} }; }
}
export class LocalDatabase implements Database {
  constructor(readonly path: string) {}
  async initialize(schema: string) { await mkdir(dirname(this.path),{recursive:true}); await this.execute(schema); }
  async migrate(directory: string) {
    await this.initialize('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
    for(const name of (await readdir(directory)).filter(name=>/^\d+.*\.sql$/.test(name)).sort()) {
      if(await this.prepare('SELECT name FROM local_migrations WHERE name=?').bind(name).first())continue;
      await this.execute(`BEGIN IMMEDIATE; ${await readFile(join(directory,name),'utf8')}; INSERT INTO local_migrations(name) VALUES(${literal(name)}); COMMIT`);
    }
  }
  prepare(sql: string) { return new LocalStatement(this,sql); }
  async batch(statements: Statement[]) {
    // The CLI's -bail stops at a failed input line. Keep COMMIT on its own
    // line so a failed statement cannot commit earlier writes in that batch.
    await this.execute(`BEGIN IMMEDIATE;\n${statements.map(s=>(s as LocalStatement).text()).join(';\n')};\nCOMMIT`);
    return [];
  }
  execute(sql: string): Promise<string> {
    return new Promise((resolve,reject)=>{
      const child = execFile('sqlite3',['-batch','-bail','-json',this.path],{maxBuffer:4*1024*1024},(error,stdout)=>error?reject(error):resolve(stdout.trim()));
      child.stdin!.end(`.timeout 5000\nPRAGMA foreign_keys=ON;\n${sql};\n`);
    });
  }
}
