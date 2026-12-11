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

import { exec, spawn } from 'child_process'
import { promisify } from 'util'
import Logger from '@adobe/aio-lib-core-logging'

const execPromise = promisify(exec)
const aioLogger = Logger('commerce:runCommand.js')

/**
 * Runs a command non-interactively. Supports optional cwd and other exec options.
 *
 * @param {string} command - The shell command to run
 * @param {object} [options={}] - Options passed to exec (e.g. { cwd: '/path/to/dir' })
 * @returns {Promise<{stdout: string, stderr: string}>}
 */
export async function runCommand (command, options = {}) {
  try {
    const { stdout, stderr } = await execPromise(command, options)
    aioLogger.debug('stdout:', stdout)
    aioLogger.debug('stderr:', stderr)
    return { stdout, stderr }
  } catch (error) {
    aioLogger.debug(error)
    throw error
  }
}

/**
 * Runs a command interactively with inherited stdin/stdout and captured stderr.
 * Stderr is forwarded to the terminal in real time AND collected so callers
 * can inspect it when the command fails.
 *
 * @param {string} command - The shell command to run
 * @param {object} [options={}] - Options for spawn (e.g. { cwd: '/path/to/dir' })
 * @returns {Promise<number>} - Exit code of the spawned process
 */
export function runInteractiveCommand (command, options = {}) {
  return new Promise((resolve, reject) => {
    const stderrChunks = []
    const proc = spawn(command, [], {
      stdio: ['inherit', 'inherit', 'pipe'],
      shell: true,
      ...options
    })
    proc.stderr.on('data', (chunk) => {
      process.stderr.write(chunk)
      stderrChunks.push(chunk)
    })
    proc.on('close', (code, signal) => {
      if (code !== 0) {
        const err = new Error(`Command exited with code ${code}${signal ? ` (signal: ${signal})` : ''}`)
        err.stderr = Buffer.concat(stderrChunks).toString()
        reject(err)
      } else {
        resolve(code ?? 0)
      }
    })
    proc.on('error', (err) => {
      reject(err)
    })
  })
}
