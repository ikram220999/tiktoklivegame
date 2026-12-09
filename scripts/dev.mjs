import { concurrently } from "concurrently";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { result } = concurrently(
  [
    { command: "npm run dev", name: "server", prefixColor: "cyan", cwd: resolve(projectRoot, "server") },
    { command: "npm run dev", name: "client", prefixColor: "magenta", cwd: resolve(projectRoot, "client") },
  ],
  {
    prefix: "name",
    killOthersOn: ["failure", "success"],
    prefixColors: ["cyan", "magenta"],
  },
);

result.catch((error) => {
  console.error("Could not run Cozy Island:", error);
  process.exitCode = 1;
});
