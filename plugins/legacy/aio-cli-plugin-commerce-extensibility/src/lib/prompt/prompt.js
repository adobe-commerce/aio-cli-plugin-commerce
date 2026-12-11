/*
Copyright 2024 Adobe. All rights reserved.
This file is licensed to you under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License. You may obtain a copy
of the License at http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software distributed under
the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
OF ANY KIND, either express or implied. See the License for the specific language
governing permissions and limitations under the License.
*/

import Logger from '@adobe/aio-lib-core-logging'
import { confirm, input, search } from '@inquirer/prompts'
const aioLogger = Logger('commerce:prompt.js')
/**
 *
 * @param message
 */
export async function promptConfirm (message) {
  const res = await confirm({ message })
  aioLogger.debug(`promptConfirm: ${res}`)
  return res
}

/**
 *
 * @param message
 */
export async function promptInput (message) {
  const res = await input({ message })
  aioLogger.debug(`promptInput: ${res}`)
  return res
}

/**
 *
 * @param message
 * @param choices
 */
export async function promptSelect (message, choices) {
  const res = await search({
    message,
    source: async (input, { signal }) => {
      if (!input) { return choices }

      // return fuzzy search results from the choices array
      const fuzzyResults = choices.filter(choice => choice.toLowerCase().includes(input.toLowerCase()))
      return fuzzyResults
    }
  })
  aioLogger.debug(`promptSelect: ${res}`)
  return res
}
