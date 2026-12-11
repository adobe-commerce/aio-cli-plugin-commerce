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

import { promisify } from 'util'
import { exec } from 'child_process'
import Logger from '@adobe/aio-lib-core-logging'
const aioLogger = Logger('commerce:openBrowser.js')

const execPromise = promisify(exec)
/**
 *
 * @param url - the url to open
 */
async function openBrowser (url) {
  if (!url.startsWith('https://')) {
    throw Error('url must start with https://')
  }

  let command

  switch (process.platform) {
    case 'darwin': // macOS
      command = `open "${url}"`
      break
    case 'win32': // Windows
      command = `start "" "${url}"`
      break
    case 'linux': // Linux
      command = `xdg-open "${url}"`
      break
    default:
      aioLogger.error('Unsupported platform:', process.platform)
      return
  }

  try {
    await execPromise(command)
  } catch (error) {
    if (error) {
      aioLogger.warn('Failed to open browser.')
      aioLogger.debug(error)
    }
  }
}

export { openBrowser }
