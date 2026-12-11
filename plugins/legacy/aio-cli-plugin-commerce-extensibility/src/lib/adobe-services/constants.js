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

import EnvLib from '@adobe/aio-lib-env'

const { getCliEnv } = EnvLib
const clientEnv = getCliEnv()

const PROD_CONSTANTS = {
  AIO_CLI_API_KEY: 'aio-cli-console-auth',
  CCM_BASE_URL: 'https://ccm.api.commerce.adobe.com'
}

const STAGE_CONSTANTS = {
  AIO_CLI_API_KEY: 'aio-cli-console-auth-stage',
  CCM_BASE_URL: 'https://ccm-stage.api.commerce.adobe.com'
}

export default clientEnv === 'stage' ? STAGE_CONSTANTS : PROD_CONSTANTS
