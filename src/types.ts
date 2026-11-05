export interface IGroupSystem {
  signal(groupId: number, signal: NodeJS.Signals | 0): void;
  now(): number;
  sleep(milliseconds: number): Promise<void>;
}

export interface IRunOptions {
  command: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs?: number;
  graceMs?: number;
}

export interface IRunSystem {
  createStopper(groupId: number, graceMs: number): () => Promise<void>;
}

export interface ICliOptions {
  timeout: number;
  grace: number;
}

export interface ICliContext {
  cwd: string;
  env: NodeJS.ProcessEnv;
  writeOut(text: string): void;
  writeErr(text: string): void;
  writeSkill(text: string): Promise<void>;
  run(options: IRunOptions): Promise<number>;
  setExitCode(code: number): void;
}
