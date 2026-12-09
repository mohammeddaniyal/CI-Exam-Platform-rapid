import { runCProgram } from './c-runner';

interface WorkerRequest {
  requestId: string;
  code: string;
  stdin: string;
  timeoutMs: number;
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const { requestId, code, stdin, timeoutMs } = event.data;
  const result = runCProgram(code, stdin, { timeoutMs });
  self.postMessage({ requestId, result });
});
