import { AppError } from "../shared/errors";
interface Job {
  key: string;
  provider: string;
  controller: AbortController;
  run: (signal: AbortSignal) => Promise<unknown>;
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
  running: boolean;
  settled: boolean;
}
export class RequestManager {
  private jobs = new Map<string, Job>();
  private running = new Map<string, number>();
  constructor(
    private limit = 2,
    private queueLimit = 10,
    private totalTimeout = 11000,
  ) {}
  submit<T>(
    key: string,
    provider: string,
    run: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    if (this.jobs.has(key))
      return Promise.reject(new AppError("INVALID_REQUEST", "重复的请求编号"));
    if (
      [...this.jobs.values()].filter((j) => !j.running).length >=
      this.queueLimit
    )
      return Promise.reject(new AppError("BUSY", "查询较多，请稍后重试"));
    return new Promise<T>((resolve, reject) => {
      const job: Job = {
        key,
        provider,
        controller: new AbortController(),
        run,
        resolve: resolve as (v: unknown) => void,
        reject,
        timer: setTimeout(
          () => this.finish(key, new AppError("TIMEOUT", "查询超时，请重试")),
          this.totalTimeout,
        ),
        running: false,
        settled: false,
      };
      this.jobs.set(key, job);
      this.drain();
    });
  }
  cancel(key: string): boolean {
    if (!this.jobs.has(key)) return false;
    this.finish(key, new AppError("CANCELLED", "查询已取消"));
    return true;
  }
  private finish(key: string, error?: unknown, value?: unknown) {
    const job = this.jobs.get(key);
    if (!job || job.settled) return;
    job.settled = true;
    clearTimeout(job.timer);
    this.jobs.delete(key);
    if (job.running)
      this.running.set(
        job.provider,
        Math.max(0, (this.running.get(job.provider) ?? 1) - 1),
      );
    if (error) {
      job.controller.abort();
      job.reject(error);
    } else job.resolve(value);
    this.drain();
  }
  private drain() {
    for (const job of this.jobs.values()) {
      if (job.running || (this.running.get(job.provider) ?? 0) >= this.limit)
        continue;
      job.running = true;
      this.running.set(job.provider, (this.running.get(job.provider) ?? 0) + 1);
      const networkTimer = setTimeout(
        () => this.finish(job.key, new AppError("TIMEOUT", "查询超时，请重试")),
        10000,
      );
      Promise.resolve()
        .then(() => job.run(job.controller.signal))
        .then(
          (value) => this.finish(job.key, undefined, value),
          (error) => this.finish(job.key, error),
        )
        .finally(() => clearTimeout(networkTimer));
    }
  }
}
