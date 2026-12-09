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

import { statusCell } from "@adobe/aio-cli-lib-commerce/output";

import { toWord } from "#lib/ccm/words";

import type { Token } from "@adobe/aio-cli-lib-commerce/output";
import type { STATES } from "#lib/ccm/words";

/** The role of each state Commerce Cloud Manager reports, by the word people type for it. */
export const STATE_ROLES = {
  "not-ready": "warning",
  "in-progress": "progress",
  provisioned: "progress",
  ready: "success",
  "deprovision-in-progress": "progress",
  deprovisioned: "muted",
  error: "error",
} as const satisfies Record<(typeof STATES)[number], Token>;

const roles = new Map<string, Token>(Object.entries(STATE_ROLES));

/**
 * The STATE cell of an instance: the state as Commerce Cloud Manager names it, in the color of its
 * role, muted for a state the command doesn't know.
 *
 * @param state - The state, such as `IN_PROGRESS`.
 */
export const stateCell = (state: string) =>
  statusCell(state, roles.get(toWord(state)));
