/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { RuleTester } from "vite-plus/lint/plugins-dev";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import plugin from "../../../scripts/lint/source-header.ts";

const header = (year: string) => `/*
 * Copyright ${year} Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */`;

const rule = plugin.rules["source-header"];

if (rule === undefined) {
  throw new Error("The source-header plugin has no source-header rule.");
}

const tester = new RuleTester();

describe("source-header", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      now: new Date("2031-06-01T00:00:00Z"),
      toFake: ["Date"],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("accepts the header with any year, after an optional shebang", () => {
    expect(() => {
      tester.run("source-header", rule, {
        valid: [
          `${header("2019")}\n\nexport const a = 1;\n`,
          `#!/usr/bin/env node\n\n${header("2024")}\n\nrun();\n`,
        ],
        invalid: [],
      });
    }).not.toThrow();
  });

  it("inserts the header with the current year when it is missing", () => {
    expect(() => {
      tester.run("source-header", rule, {
        valid: [],
        invalid: [
          {
            code: "export const a = 1;\n",
            errors: [{ messageId: "missing" }],
            output: `${header("2031")}\n\nexport const a = 1;\n`,
          },
          {
            code: "#!/usr/bin/env node\n\nrun();\n",
            errors: [{ messageId: "missing" }],
            output: `#!/usr/bin/env node\n\n${header("2031")}\n\nrun();\n`,
          },
        ],
      });
    }).not.toThrow();
  });

  it("keeps a leading doc comment below the inserted header", () => {
    expect(() => {
      tester.run("source-header", rule, {
        valid: [],
        invalid: [
          {
            code: "/** A sanitized failure. */\nexport class Failure extends Error {}\n",
            errors: [{ messageId: "missing" }],
            output: `${header("2031")}\n\n/** A sanitized failure. */\nexport class Failure extends Error {}\n`,
          },
        ],
      });
    }).not.toThrow();
  });

  it("reports a different copyright comment without fixing it", () => {
    expect(() => {
      tester.run("source-header", rule, {
        valid: [],
        invalid: [
          {
            code: "/* eslint-disable */\n\n/*\nCopyright 2024 Adobe. All rights reserved.\n*/\nrun();\n",
            errors: [{ messageId: "mismatched" }],
            output: null,
          },
        ],
      });
    }).not.toThrow();
  });
});
