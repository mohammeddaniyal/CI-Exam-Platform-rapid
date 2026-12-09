declare module 'JSCPP' {
  export interface JSCPPConfig {
    stdio?: {
      write?: (chunk: string) => void;
      drain?: () => void;
    };
    maxTimeout?: number;
    unsigned_overflow?: 'error' | 'warn' | 'ignore';
    debug?: boolean;
  }

  const JSCPP: {
    run(code: string, input?: string, config?: JSCPPConfig): number;
  };

  export default JSCPP;
}
