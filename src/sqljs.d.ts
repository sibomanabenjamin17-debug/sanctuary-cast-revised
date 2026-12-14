declare module 'sql.js' {
  export interface SqlJsQueryResult {
    columns: string[];
    values: Array<Array<string | number | Uint8Array | null>>;
  }

  export interface SqlJsDatabase {
    exec(sql: string): SqlJsQueryResult[];
    close(): void;
  }

  export interface SqlJsStatic {
    Database: new (data?: Uint8Array) => SqlJsDatabase;
  }

  export interface SqlJsConfig {
    locateFile?: (url: string, scriptDirectory: string) => string;
  }

  export default function initSqlJs(config?: SqlJsConfig): Promise<SqlJsStatic>;
}
