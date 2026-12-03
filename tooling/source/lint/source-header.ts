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

import { definePlugin, defineRule } from "vite-plus/lint/plugins";

const yearToken = "{year}";

const lines = [
  "/*",
  ` * Copyright ${yearToken} Adobe. All rights reserved.`,
  ' * This file is licensed to you under the Apache License, Version 2.0 (the "License");',
  " * you may not use this file except in compliance with the License. You may obtain a copy",
  " * of the License at http://www.apache.org/licenses/LICENSE-2.0",
  " *",
  " * Unless required by applicable law or agreed to in writing, software distributed under",
  ' * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS',
  " * OF ANY KIND, either express or implied. See the License for the specific language",
  " * governing permissions and limitations under the License.",
  " */",
];

const escapeRegex = (text: string) =>
  text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

const headerPattern = new RegExp(
  `^${lines
    .map((line) =>
      escapeRegex(line).replace(escapeRegex(yearToken), String.raw`\d{4}`)
    )
    .join(String.raw`\r?\n`)}(?:\r?\n|$)`,
  "u"
);

const hashbang = /^#![^\n]*\n?/u;
const leadingWhitespace = /^\s*/u;
const leadingComments = /^(?:\s*(?:\/\*[\s\S]*?\*\/|\/\/[^\n]*))*/u;
const copyright = /copyright/iu;

const sourceHeader = defineRule({
  meta: {
    type: "problem",
    fixable: "code",
    docs: {
      description:
        "Start every source file with the Adobe Apache 2.0 license header.",
    },
    messages: {
      missing:
        "Add the Adobe Apache 2.0 license header at the top of the file.",
      mismatched:
        "The leading copyright comment doesn't match the Adobe Apache 2.0 license header. Replace it by hand.",
    },
  },
  create(context) {
    return {
      Program(program) {
        const { text } = context.sourceCode;
        const hashbangEnd = hashbang.exec(text)?.[0].length ?? 0;

        const start =
          hashbangEnd +
          (leadingWhitespace.exec(text.slice(hashbangEnd))?.[0].length ?? 0);

        const rest = text.slice(start);

        if (headerPattern.test(rest)) {
          return;
        }

        if (copyright.test(leadingComments.exec(rest)?.[0] ?? "")) {
          context.report({ node: program, messageId: "mismatched" });

          return;
        }

        const header = lines
          .join("\n")
          .replace(yearToken, String(new Date().getFullYear()));

        const separator = hashbangEnd > 0 ? "\n" : "";

        context.report({
          node: program,
          messageId: "missing",
          fix: (fixer) =>
            fixer.replaceTextRange(
              [hashbangEnd, start],
              `${separator}${header}\n\n`
            ),
        });
      },
    };
  },
});

export default definePlugin({
  meta: { name: "source-header" },
  rules: { "source-header": sourceHeader },
});
