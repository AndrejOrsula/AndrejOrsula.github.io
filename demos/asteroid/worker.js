// A web worker of the asteroid demo (`src/workers.rs`). The page sends the
// compiled WebAssembly module once, then jobs: each job is a Float64Array
// that names a range of vertices and the recipe's parameters. The worker
// answers with the job, the displaced vertices of that range and the time
// it took.
import init, { displace_vertices } from "./asteroid.js";

let ready = Promise.reject(new Error("no module received"));
ready.catch(() => {});

self.onmessage = async ({ data }) => {
  if (data instanceof WebAssembly.Module) {
    ready = init({ module_or_path: data });
    ready.catch(() => {});
    return;
  }
  try {
    await ready;
    const start = performance.now();
    const positions = displace_vertices(data);
    const ms = performance.now() - start;
    self.postMessage({ job: data, positions, ms }, [positions.buffer]);
  } catch (error) {
    self.postMessage({ job: data, error: String(error) });
  }
};
