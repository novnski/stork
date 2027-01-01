// oxlint-disable effecttsgo/node-builtin-import -- The macOS helper passes a live file descriptor to lockf and owns the connector process.
// oxlint-disable effecttsgo/global-timers -- This standalone child bounds shutdown even when the desktop has already exited.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";

const [lockPath, binary, tokenPath] = process.argv.slice(2);
if (!lockPath || !binary || !tokenPath) process.exit(1);

// lockf locks the shared open file description. Keeping the descriptor open until
// process exit serializes a relaunch with the previous connector's shutdown.
const lock = NodeFS.openSync(lockPath, "a", 0o600);
const acquired = NodeChildProcess.spawnSync("/usr/bin/lockf", ["-t", "0", "3"], {
  stdio: ["ignore", "ignore", "ignore", lock],
});
if (acquired.status !== 0) process.exit(1);

const connector = NodeChildProcess.spawn(
  binary,
  ["tunnel", "--no-autoupdate", "run", "--token-file", tokenPath],
  { stdio: "ignore" },
);
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  connector.kill("SIGTERM");
  setTimeout(() => connector.kill("SIGKILL"), 1_500).unref();
}

connector.once("error", () => process.exit(1));
connector.once("exit", () => process.exit(stopping ? 0 : 1));
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
// The desktop owns the only writer. Even a crash or SIGKILL closes the pipe.
process.stdin.once("close", stop);
process.stdin.once("error", stop);
process.stdin.resume();
