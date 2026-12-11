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

import config from '@adobe/aio-lib-core-config'
import Logger from '@adobe/aio-lib-core-logging'
const aioLogger = Logger('commerce:configs.js')

/**
 * Overwrites default config values based on user inputs in prior steps.
 *
 * Notes: We will use mesh or other endpoint urls if provided. If none are
 * defined (mesh or saas) we use the default value from the
 * source config.
 *
 * TODO delete when helix 4 boilerplate (ccdm-demo-store/adobe-demo-store) are gone
 * @param configSource  the config source as string or json
 * @returns modified config, with values desired by user
 */
export function modifyConfig (configSource) {
  const { saas, meshUrl } = config.get('commerce.datasource')
  const { org: gitOrg, repo: gitRepo } = config.get('commerce.github')

  // convert source to json if a string
  let configJson = configSource
  if (typeof configSource === 'string') {
    configJson = JSON.parse(configSource)
  }

  configJson.data = configJson.data.map((item) => {
    switch (item.key) {
      case 'commerce-endpoint':
        item.value = meshUrl || saas || item.value
        break
      case 'commerce-core-endpoint':
        item.value = meshUrl || saas || item.value
        break
      case 'commerce-store-url':
        item.value = `https://main--${gitRepo}--${gitOrg}.aem.live/`
        break
      case 'commerce.headers.cs.Magento-Environment-Id':
        item.value = config.get('commerce.environmentId') || item.value
        break
      case 'commerce.headers.cs.x-api-key':
        item.value = config.get('commerce.apiKey') || item.value
        break
      default:
        aioLogger.debug(`NOT overwriting ${item.key}: ${item.value}`)
        break
    }

    return item
  })
  aioLogger.debug('modified config:', JSON.stringify(configJson, null, 2))
  return JSON.stringify(configJson)
}

/**
 * Modifies block library config and replaces references with new org/site
 * @param configSource
 * @returns stringified config
 */
export function modifyDaBlockLibraryConfig (configSource) {
  const { org: gitOrg, repo: gitRepo } = config.get('commerce.github')
  // convert source to json if a string
  let configJson = configSource
  if (typeof configSource === 'string') {
    configJson = JSON.parse(configSource)
  }

  configJson.data.data = configJson.data.data.map(item => {
    item.path = item.path.replace('adobe-commerce/boilerplate', `${gitOrg}/${gitRepo}`)
    return item
  })

  aioLogger.debug('modified block config:', JSON.stringify(configJson, null, 2))
  return JSON.stringify(configJson)
}

/**
 * Creates a da site config for DA library
 * @returns stringified config
 */
export function createDaSiteConfig () {
  const { org: gitOrg, repo: gitRepo } = config.get('commerce.github')
  const basePath = `https://content.da.live/${gitOrg}/${gitRepo}/.da/library`

  const configJson = {
    data: {
      total: 1,
      limit: 1,
      offset: 0,
      data: [{}],
      ':colWidths': []
    },
    library: {
      total: 1,
      limit: 1,
      offset: 0,
      data: [
        {
          title: 'Blocks',
          path: `${basePath}/blocks.json`,
          format: ''
        }
      ],
      ':colWidths': [75, 500, 100]
    },
    ':names': ['data', 'library'],
    ':version': 3,
    ':type': 'multi-sheet'
  }
  aioLogger.debug('created da site config:', JSON.stringify(configJson, null, 2))
  return JSON.stringify(configJson)
}
