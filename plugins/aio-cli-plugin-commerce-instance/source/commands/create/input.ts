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
import type { Output } from "@adobe/aio-cli-lib-commerce/output";
import { autocomplete, text } from "@clack/prompts";
import { picklist, safeParse } from "valibot";

import type { CreateInput, Metadata } from "#lib/commerce-cloud-manager/types";

interface CreateFlags {
  name?: string;
  product: string;
  type?: string;
  region?: string;
  "data-pack"?: string;
  description?: string;
}

const requiredInput = async (
  name: string,
  value: string | undefined,
  output: Output,
  choices?: string[]
) => {
  if (value !== undefined) {
    return value;
  }

  if (choices?.length === 0) {
    throw new CommandError({
      code: "no-available-values",
      message: `No ${name} values are available.`,
      hint: "Check the instance metadata and the organization's entitlements.",
    });
  }

  return await output.ask(name, async (io) =>
    choices === undefined
      ? await text({
          ...io,
          message: `Enter ${name}`,
          validate: (answer) =>
            (answer ?? "").trim() === "" ? `Enter ${name}.` : undefined,
        })
      : await autocomplete({
          ...io,
          message: `Choose ${name}`,
          options: choices.map((choice) => ({ value: choice })),
        })
  );
};

/** Validate creation input against current metadata, prompting only when permitted. */
export const creationInput = async (
  flags: CreateFlags,
  metadata: Metadata,
  output: Output
) => {
  const product = safeParse(
    picklist(["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"]),
    flags.product
  );

  if (!product.success) {
    throw new CommandError({
      code: "invalid-product",
      message: "Unsupported creation product.",
      hint: "Choose COMMERCE_AS_A_CLOUD_SERVICE or COMMERCE_OPTIMIZER.",
      exit: "usage",
    });
  }

  const suppliedName = await requiredInput("name", flags.name, output);

  const name = suppliedName.trim();

  const suppliedType = await requiredInput("type", flags.type, output, [
    ...new Set(
      metadata.regions
        .filter((region) => region.products.includes(flags.product))
        .flatMap((region) =>
          region.environments.map((env) => env.toLowerCase())
        )
    ),
  ]);

  const type = suppliedType.toUpperCase();

  const regions = metadata.regions
    .filter(
      (region) =>
        region.products.includes(flags.product) &&
        region.environments.includes(type)
    )
    .map((region) => region.code);

  const region = await requiredInput("region", flags.region, output, regions);

  if (!name || !regions.includes(region)) {
    throw new CommandError({
      code: "invalid-create-input",
      message: "The creation inputs do not match available metadata.",
      hint: "Use instance metadata to choose a supported product, type and region.",
      exit: "usage",
    });
  }

  const dataPack = flags["data-pack"];

  if (
    dataPack !== undefined &&
    !metadata.availableDataPacks.some(
      (entry) =>
        entry.code === dataPack &&
        entry.products.includes(flags.product) &&
        entry.environments.includes(type)
    )
  ) {
    throw new CommandError({
      code: "invalid-data-pack",
      message: "The data pack is unavailable for this product and type.",
      hint: "Choose a compatible data pack from instance metadata.",
      exit: "usage",
    });
  }

  const result: CreateInput = {
    name,
    product: product.output,
    type,
    region,
    description: flags.description,
    dataPack: dataPack === undefined ? undefined : { code: dataPack },
  };

  return result;
};
