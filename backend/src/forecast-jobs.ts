import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
export function scheduleForecasts(refresh: () => Promise<void>) {
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await refresh();
    } finally {
      busy = false;
    }
  };
  if (!process.env.REDIS_URL) {
    const tick = () =>
      void run().catch(() =>
        console.warn(JSON.stringify({ job: "forecast", state: "failed" })),
      );
    tick();
    const timer = setInterval(tick, 60000);
    timer.unref();
    return () => clearInterval(timer);
  }
  const connection = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: null,
  });
  const name = "footstat-forecasts";
  const queue = new Queue(name, { connection });
  const worker = new Worker(name, run, { connection, concurrency: 1 });
  worker.on("error", () =>
    console.warn(JSON.stringify({ job: name, state: "redis-unavailable" })),
  );
  void queue
    .upsertJobScheduler(
      "refresh",
      { every: 60000 },
      {
        name: "refresh",
        opts: {
          attempts: 3,
          backoff: { type: "exponential", delay: 2000 },
          removeOnComplete: 5,
          removeOnFail: 10,
        },
      },
    )
    .catch(() => console.warn("Forecast scheduler unavailable"));
  return async () => {
    await worker.close();
    await queue.close();
    await connection.quit();
  };
}
