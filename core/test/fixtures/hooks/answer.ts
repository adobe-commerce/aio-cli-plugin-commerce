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

import { CommandError } from "@adobe/aio-cli-lib-commerce";

/**
 * Answers the `test:ask` hook with the question it got. It refuses the question `secret` and
 * answers the question `riddle` with a number, which the command can't read.
 */
const answer = ({ question }: { question: string }) => {
  if (question === "secret") {
    throw new CommandError({ code: "question-refused", message: "No." });
  }

  return { answer: question === "riddle" ? 42 : question };
};

export default answer;
