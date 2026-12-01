import { mkdtempSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import config from "@adobe/aio-lib-core-config";
import { afterAll, beforeEach, vi } from "vite-plus/test";

const directory = mkdtempSync(path.join(tmpdir(), "commerce-instance-test-"));
const configFile = path.join(directory, "aio");

for (const key of Object.keys(process.env)) {
  if (key.startsWith("AIO_")) {
    vi.stubEnv(key, undefined);
  }
}

vi.stubEnv("AIO_CONFIG_FILE", configFile);

vi.stubEnv("XDG_CONFIG_HOME", directory);

vi.stubEnv("HOME", directory);

beforeEach(() => {
  writeFileSync(
    configFile,
    JSON.stringify({
      console: { org: { id: 12_345, code: "org@AdobeOrg", name: "Test org" } },
      ims: {
        contexts: {
          cli: {
            env: "prod",
            access_token: {
              token: "test-user-token",
              expiry: Date.now() + 3_600_000,
            },
          },
        },
      },
    })
  );

  config.reload();
});

afterAll(() => {
  rmSync(configFile, { force: true });

  rmdirSync(directory);

  vi.unstubAllEnvs();
});
