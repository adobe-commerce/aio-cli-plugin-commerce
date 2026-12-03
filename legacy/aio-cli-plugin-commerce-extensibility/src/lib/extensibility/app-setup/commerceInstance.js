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
import { getAndSelectInstances, findInstanceByName } from '../../adobe-services/accs.js'
import { promptInput } from '../../prompt/prompt.js'
import Logger from '@adobe/aio-lib-core-logging'

const aioLogger = Logger('commerce:app-setup:commerceInstance.js')

/** Ensures URL has https, optionally appends /graphql if missing */
function normalizeGraphQLUrl (input) {
  let url = String(input).trim()
  if (!url) return null
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url
  }
  if (/^http:\/\//i.test(url)) {
    url = url.replace(/^http:\/\//i, 'https://')
  }
  if (!/\/graphql\/?$/i.test(url)) {
    url = url.replace(/\/?$/, '/graphql')
  }
  return url
}

/**
 * Gets the Commerce GraphQL endpoint URL.
 *
 * When `instanceUrl` is provided, normalizes and returns it directly.
 * When `instanceName` is provided, looks up the instance by name from the tenant API.
 * Otherwise falls back to the interactive selection flow.
 *
 * @param {object} [options={}]
 * @param {string} [options.instanceUrl] - Direct Commerce GraphQL URL (--instance flag)
 * @param {string} [options.instanceName] - Instance name to look up (--instance-name flag)
 * @returns {Promise<string>} The GraphQL endpoint URL
 */
export async function getCommerceGraphQLUrl ({ instanceUrl, instanceName } = {}) {
  if (instanceUrl) {
    const normalized = normalizeGraphQLUrl(instanceUrl)
    if (!normalized) {
      throw new Error('Invalid --instance URL. Please provide a valid Commerce GraphQL endpoint URL.')
    }
    console.log(`Using Commerce instance URL: ${normalized}`)
    return normalized
  }

  if (instanceName) {
    return findInstanceByName(instanceName)
  }

  try {
    const url = await getAndSelectInstances()
    if (url) {
      return url
    }
  } catch (error) {
    aioLogger.debug('Commerce instance fetch failed, falling back to manual entry:', error)
    console.log(`   ⚠️  ${error.message}`)
    console.log('      You can enter your Commerce GraphQL endpoint URL manually below.')
  }

  const manualUrl = await promptInput(
    'Enter your Commerce GraphQL endpoint URL (e.g. https://your-tenant.api.commerce.adobe.com/tenant-id/graphql):'
  )
  const normalized = normalizeGraphQLUrl(manualUrl)
  if (!normalized) {
    throw new Error('Invalid URL. Please provide a valid Commerce GraphQL endpoint URL.')
  }
  return normalized
}
