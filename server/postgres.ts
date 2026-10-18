import type {Database,SqlValue,Statement} from './db.js';

export interface QueryResult {rows:unknown[];rowCount:number|null}
export interface SqlConnection {query(sql:string,values?:SqlValue[]):Promise<QueryResult>}
export interface TransactionConnection extends SqlConnection {release():void}
export interface SqlPool extends SqlConnection {connect():Promise<TransactionConnection>}

/** Translate placeholders only; values always travel separately to PostgreSQL. */
export function postgresQuery(sql:string,values:SqlValue[]) {
  let count=0;
  const text=sql.replace(/'(?:''|[^'])*'|"(?:""|[^"])*"|--[^\n]*|\/\*[\s\S]*?\*\/|\?/g,token=>token==='?'?`$${++count}`:token);
  if(count!==values.length)throw new Error('SQL parameter mismatch');
  return {text,values};
}
class PostgresStatement implements Statement {
  constructor(readonly pool:SqlPool,readonly sql:string,readonly values:SqlValue[]=[]) {}
  bind(...values:SqlValue[]) {return new PostgresStatement(this.pool,this.sql,values);}
  async execute(connection:SqlConnection=this.pool) {
    const {text,values}=postgresQuery(this.sql,this.values);
    return connection.query(text,values);
  }
  async all<T>() {return {results:(await this.execute()).rows as T[]};}
  async first<T>() {return (await this.all<T>()).results[0] ?? null;}
  async run() {return {meta:{changes:(await this.execute()).rowCount ?? 0}};}
}
export class PostgresDatabase implements Database {
  constructor(readonly pool:SqlPool) {}
  prepare(sql:string) {return new PostgresStatement(this.pool,sql);}
  async batch(statements:Statement[]) {
    if(statements.some(s=>!(s instanceof PostgresStatement) || s.pool!==this.pool))throw new Error('Mixed database batch');
    const client=await this.pool.connect();
    try {
      await client.query('BEGIN');
      for(const statement of statements)await (statement as PostgresStatement).execute(client);
      await client.query('COMMIT');
    }catch(error){try{await client.query('ROLLBACK');}catch{/* Preserve original failure. */}throw error;}
    finally{client.release();}
    return [];
  }
  async claimSweep(now:number):Promise<boolean> {
    const row=await this.prepare("INSERT INTO maintenance_jobs(job,lease_until) VALUES('payments',?) ON CONFLICT(job) DO UPDATE SET lease_until=excluded.lease_until WHERE maintenance_jobs.lease_until<=? RETURNING job").bind(now+120000,now).first();
    return !!row;
  }
}
