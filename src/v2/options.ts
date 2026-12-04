// The MIT License (MIT)
//
// Copyright (c) 2021 Firebase
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

/**
 * Options to configure cloud functions.
 * @packageDocumentation
 */

import {
  convertIfPresent,
  copyIfPresent,
  durationFromSeconds,
  serviceAccountFromShorthand,
} from "../common/encoding";
import { RESET_VALUE, ResetValue } from "../common/options";
import { assertNever } from "../common/utilities/assertions";
import { ManifestEndpoint } from "../runtime/manifest";
import { TriggerAnnotation } from "./core";
import { declaredParams, Expression } from "../params";
import { ParamSpec, SupportedSecretParam } from "../params/types";
import { HttpsOptions } from "./providers/https";
import * as logger from "../logger";

export { RESET_VALUE } from "../common/options";

/**
 * Maximum timeout in seconds for event-handling functions (e.g. Firestore,
 * Realtime Database, Pub/Sub, Storage, Eventarc, alerts).
 * See https://firebase.google.com/docs/functions/manage-functions
 * @internal
 */
export const MAX_EVENT_TIMEOUT_SECONDS = 540;

/**
 * Maximum timeout in seconds for HTTPS and callable functions.
 * @internal
 */
export const MAX_HTTPS_TIMEOUT_SECONDS = 3600;

/**
 * Maximum timeout in seconds for scheduled and Task Queue functions.
 * @internal
 */
export const MAX_SCHEDULED_OR_TASK_TIMEOUT_SECONDS = 1800;

/**
 * Maximum timeout in seconds for Identity blocking functions.
 * @internal
 */
export const MAX_IDENTITY_TIMEOUT_SECONDS = 7;

/**
 * Function category used to pick a `timeoutSeconds` upper bound.
 * @internal
 */
export type TimeoutKind = "event" | "https" | "scheduledOrTask" | "identity";

/**
 * List of all regions supported by Cloud Functions (2nd gen).
 */
export type SupportedRegion =
  | "asia-east1"
  | "asia-northeast1"
  | "asia-northeast2"
  | "europe-north1"
  | "europe-west1"
  | "europe-west4"
  | "us-central1"
  | "us-east1"
  | "us-east4"
  | "us-west1"
  | "asia-east2"
  | "asia-northeast3"
  | "asia-southeast1"
  | "asia-southeast2"
  | "asia-south1"
  | "australia-southeast1"
  | "europe-central2"
  | "europe-west2"
  | "europe-west3"
  | "europe-west6"
  | "northamerica-northeast1"
  | "southamerica-east1"
  | "us-west2"
  | "us-west3"
  | "us-west4";

/**
 * List of available memory options supported by Cloud Functions.
 */
export type MemoryOption =
  | "128MiB"
  | "256MiB"
  | "512MiB"
  | "1GiB"
  | "2GiB"
  | "4GiB"
  | "8GiB"
  | "16GiB"
  | "32GiB";

const MemoryOptionToMB: Record<MemoryOption, number> = {
  "128MiB": 128,
  "256MiB": 256,
  "512MiB": 512,
  "1GiB": 1024,
  "2GiB": 2048,
  "4GiB": 4096,
  "8GiB": 8192,
  "16GiB": 16384,
  "32GiB": 32768,
};

/**
 * List of available options for `VpcConnectorEgressSettings`.
 */
export type VpcEgressSetting = "PRIVATE_RANGES_ONLY" | "ALL_TRAFFIC";

/**
 * List of available options for `IngressSettings`.
 */
export type IngressSetting = "ALLOW_ALL" | "ALLOW_INTERNAL_ONLY" | "ALLOW_INTERNAL_AND_GCLB";

/**
 * Interface for a direct VPC network connection.
 * At least one of network or subnetwork must be specified.
 */
export interface NetworkInterface {
  /**
   * Network to use for VPC direct connect.
   * network or subnetwork must be specified to use VPC direct connect, though
   * both can be specified as well. "default" is an acceptable value.
   * Mutually exclusive with vpcConnector.
   */
  network?: string | Expression<string> | ResetValue;

  /**
   * Subnetwork to use for VPC direct connect.
   * network or subnetwork must be specified to use VPC direct connect, though
   * both can be specified as well. "default" is an acceptable value.
   * Mutually exclusive with vpcConnector.
   */
  subnetwork?: string | Expression<string> | ResetValue;

  /**
   * Tags for VPC traffic.
   * An optional field for VPC direct connect
   * mutually exclusive with vpcConnector.
   */
  tags?: string | string[] | Expression<string> | Expression<string[]> | ResetValue;
}

/**
 * `GlobalOptions` are options that can be set across an entire project.
 * These options are common to HTTPS and event handling functions.
 */
export interface GlobalOptions {
  /**
   * If true, do not deploy or emulate this function.
   */
  omit?: boolean | Expression<boolean>;

  /**
   * Region where functions should be deployed.
   */
  region?: SupportedRegion | string | Expression<string> | ResetValue;

  /**
   * Amount of memory to allocate to a function.
   */
  memory?: MemoryOption | Expression<number> | ResetValue;

  /**
   * Timeout for the function in seconds, possible values are 0 to 540.
   * HTTPS functions can specify a higher timeout.
   *
   * @remarks
   * The minimum timeout for a 2nd gen (and 1st gen) function is 0s; this has the precise
   * meaning of being 'un-set' and ends up defaulting to 60s.
   * The maximum timeout for a function depends on the type of function:
   * Event handling functions have a
   * maximum timeout of 540s (9 minutes). HTTPS and callable functions have a
   * maximum timeout of 3,600s (1 hour). Task queue and scheduled functions have a maximum
   * timeout of 1,800s (30 minutes).
   */
  timeoutSeconds?: number | Expression<number> | ResetValue;

  /**
   * Minimum number of actual instances to be running at a given time.
   *
   * @remarks
   * Instances are billed for memory allocation and 10% of CPU allocation
   * while idle.
   */
  minInstances?: number | Expression<number> | ResetValue;

  /**
   * Max number of instances that can be running in parallel.
   */
  maxInstances?: number | Expression<number> | ResetValue;

  /**
   * Number of requests a function can serve at once.
   *
   * @remarks
   * Can be applied only to functions running on Cloud Functions (2nd gen)).
   * A value of null restores the default concurrency (80 when CPU >= 1, 1 otherwise).
   * Concurrency cannot be set to any value other than 1 if `cpu` is less than 1.
   * The maximum value for concurrency is 1,000.
   */
  concurrency?: number | Expression<number> | ResetValue;

  /**
   * Fractional number of CPUs to allocate to a function.
   *
   * @remarks
   * Defaults to 1 for functions with <= 2GB RAM and increases for larger memory sizes.
   * This is different from the defaults when using the gcloud utility and is different from
   * the fixed amount assigned in Cloud Functions (1st gen).
   * To revert to the CPU amounts used in gcloud or in Cloud Functions (1st gen), set this
   * to the value "gcf_gen1"
   */
  cpu?: number | "gcf_gen1";

  /**
   * Connect a function to a specified VPC connector.
   * Mutually exclusive with networkInterface
   */
  vpcConnector?: string | Expression<string> | ResetValue;

  /**
   * Egress settings for VPC connector.
   */
  vpcConnectorEgressSettings?: VpcEgressSetting | ResetValue;

  /**
   * An alias for vpcConnectorEgressSettings.
   */
  vpcEgress?: VpcEgressSetting | ResetValue;

  /**
   * Network Interface to use with VPC Direct Connect
   */
  networkInterface?: NetworkInterface | ResetValue;

  /**
   * Specific service account for the function to run as.
   */
  serviceAccount?: string | Expression<string> | ResetValue;

  /**
   * Ingress settings which control where this function can be called from.
   */
  ingressSettings?: IngressSetting | ResetValue;

  /**
   * Invoker to set access control on HTTPS functions.
   */
  invoker?: "public" | "private" | string | string[];

  /**
   * User labels to set on the function.
   */
  labels?: Record<string, string>;

  /*
   * Secrets to bind to a function.
   */
  secrets?: SupportedSecretParam[];

  /**
   * Determines whether Firebase App Check is enforced. Defaults to false.
   *
   * @remarks
   * When true, requests with invalid tokens autorespond with a 401
   * (Unauthorized) error.
   * When false, requests with invalid tokens set `event.app` to `undefined`.
   */
  enforceAppCheck?: boolean;

  /**
   * Controls whether function configuration modified outside of function source is preserved. Defaults to false.
   *
   * @remarks
   * When setting configuration available in an underlying platform that is not yet available in the Firebase SDK
   * for Cloud Functions, we recommend setting `preserveExternalChanges` to `true`. Otherwise, when Google releases
   * a new version of the SDK with support for the missing configuration, your function's manually configured setting
   * may inadvertently be wiped out.
   */
  preserveExternalChanges?: boolean;
}

const GLOBAL_OPTIONS_SYMBOL = Symbol.for("firebase-functions:v2:globalOptions");
const globalOptionSymbols = globalThis as unknown as Record<symbol, { value?: GlobalOptions }>;

if (!globalOptionSymbols[GLOBAL_OPTIONS_SYMBOL]) {
  globalOptionSymbols[GLOBAL_OPTIONS_SYMBOL] = {};
}

/**
 * Sets default options for all functions written using the 2nd gen SDK.
 * @param options Options to set as default
 */
export function setGlobalOptions(options: GlobalOptions) {
  if (globalOptionSymbols[GLOBAL_OPTIONS_SYMBOL].value) {
    logger.warn("Calling setGlobalOptions twice leads to undefined behavior");
  }
  globalOptionSymbols[GLOBAL_OPTIONS_SYMBOL].value = options;
}

/**
 * Get the currently set default options.
 * Used only for trigger generation.
 * @internal
 */
export function getGlobalOptions(): GlobalOptions {
  return globalOptionSymbols[GLOBAL_OPTIONS_SYMBOL].value || {};
}

/**
 * Reset global options for testing.
 * @internal
 */
export function clearGlobalOptions(): void {
  delete globalOptionSymbols[GLOBAL_OPTIONS_SYMBOL].value;
}

/**
 * Additional fields that can be set on any event-handling function.
 */
export interface EventHandlerOptions extends Omit<GlobalOptions, "enforceAppCheck"> {
  /** Type of the event. */
  eventType?: string;

  /**
   * Filters events based on exact matches on the CloudEvents attributes.
   *
   * Each key-value pair represents an attribute name and its required value for exact matching.
   * Events must match all specified filters to trigger the function.
   */
  eventFilters?: Record<string, string | Expression<string>>;

  /**
   * Filters events based on path pattern matching on the CloudEvents attributes.
   *
   * Similar to eventFilters, but supports wildcard patterns for flexible matching where `*` matches
   * any single path segment, `**` matches zero or more path segments, and `{param}` captures a path segment
   * as a parameter
   */
  eventFilterPathPatterns?: Record<string, string | Expression<string>>;

  /** Whether failed executions should be delivered again. */
  retry?: boolean | Expression<boolean> | ResetValue;

  /** Region of the EventArc trigger. */
  // region?: string | Expression<string> | null;
  region?: string | Expression<string> | ResetValue;

  /** The service account that EventArc should use to invoke this function. Requires the P4SA to have ActAs permission on this service account. */
  serviceAccount?: string | Expression<string> | ResetValue;

  /** The name of the channel where the function receives events. */
  channel?: string;
}

/**
 * Validate that `timeoutSeconds` (resolved with global option fallback) is
 * finite and within the accepted range for the given function kind. Throws a
 * plain `Error` matching the v1 `assertRuntimeOptionsValid` shape so the
 * problem surfaces at function-definition time instead of at deploy time.
 * `Expression`, `RESET_VALUE`, and `undefined` are skipped. Literal numbers
 * are range checked, and other types are rejected.
 * @internal
 */
export function assertTimeoutSecondsValid(
  opts: GlobalOptions | EventHandlerOptions | HttpsOptions,
  kind: TimeoutKind
): void {
  const timeoutSeconds =
    opts.timeoutSeconds === undefined ? getGlobalOptions().timeoutSeconds : opts.timeoutSeconds;
  if (typeof timeoutSeconds !== "number") {
    if (
      timeoutSeconds === undefined ||
      timeoutSeconds instanceof Expression ||
      timeoutSeconds instanceof ResetValue
    ) {
      return;
    }
    throw new Error(
      `timeoutSeconds must be a number, Expression, or RESET_VALUE. Got ${typeof timeoutSeconds}.`
    );
  }
  // Handle the case where timeoutSeconds is NaN
  if (!Number.isFinite(timeoutSeconds)) {
    throw new Error(`timeoutSeconds must be a finite number. Got ${timeoutSeconds}.`);
  }

  let max: number;
  let label: string;
  switch (kind) {
    case "event":
      max = MAX_EVENT_TIMEOUT_SECONDS;
      label = "event-handling";
      break;
    case "https":
      max = MAX_HTTPS_TIMEOUT_SECONDS;
      label = "HTTPS and callable";
      break;
    case "scheduledOrTask":
      max = MAX_SCHEDULED_OR_TASK_TIMEOUT_SECONDS;
      label = "scheduled or task queue";
      break;
    case "identity":
      max = MAX_IDENTITY_TIMEOUT_SECONDS;
      label = "blocking";
      break;
    default:
      assertNever(kind);
  }
  if (timeoutSeconds < 0 || timeoutSeconds > max) {
    throw new Error(
      `timeoutSeconds must be between 0 and ${max} for ${label} functions. Got ${timeoutSeconds}.`
    );
  }
}

/**
 * Apply GlobalOptions to trigger definitions.
 * @internal
 */
export function optionsToTriggerAnnotations(
  opts: GlobalOptions | EventHandlerOptions | HttpsOptions,
  kind?: TimeoutKind
): TriggerAnnotation {
  if (kind !== undefined) {
    assertTimeoutSecondsValid(opts, kind);
  }
  const annotation: TriggerAnnotation = {};
  copyIfPresent(
    annotation,
    opts,
    "concurrency",
    "minInstances",
    "maxInstances",
    "ingressSettings",
    "labels",
    "vpcConnector",
    "secrets"
  );

  const vpcEgress = opts.vpcEgress ?? opts.vpcConnectorEgressSettings;
  if (vpcEgress !== undefined) {
    if (vpcEgress === null || vpcEgress instanceof ResetValue) {
      annotation.vpcConnectorEgressSettings = null;
    } else {
      annotation.vpcConnectorEgressSettings = vpcEgress;
    }
  }

  convertIfPresent(annotation, opts, "availableMemoryMb", "memory", (mem: MemoryOption) => {
    return MemoryOptionToMB[mem];
  });
  convertIfPresent(annotation, opts, "regions", "region", (region) => {
    if (typeof region === "string") {
      return [region];
    }
    return region;
  });
  convertIfPresent(
    annotation,
    opts,
    "serviceAccountEmail",
    "serviceAccount",
    serviceAccountFromShorthand
  );
  convertIfPresent(annotation, opts, "timeout", "timeoutSeconds", durationFromSeconds);
  convertIfPresent(
    annotation,
    opts as EventHandlerOptions,
    "failurePolicy",
    "retry",
    (retry: boolean) => {
      return retry ? { retry: true } : null;
    }
  );

  return annotation;
}

/**
 * Apply GlobalOptions to endpoint manifest.
 * @internal
 */
export function optionsToEndpoint(
  opts: GlobalOptions | EventHandlerOptions | HttpsOptions,
  kind?: TimeoutKind
): ManifestEndpoint {
  if (kind !== undefined) {
    assertTimeoutSecondsValid(opts, kind);
  }
  const endpoint: ManifestEndpoint = {};
  copyIfPresent(
    endpoint,
    opts,
    "omit",
    "concurrency",
    "minInstances",
    "maxInstances",
    "ingressSettings",
    "labels",
    "timeoutSeconds",
    "cpu"
  );
  convertIfPresent(endpoint, opts, "serviceAccountEmail", "serviceAccount");
  if (opts.vpcEgress && opts.vpcConnectorEgressSettings) {
    logger.warn("vpcEgress and vpcConnectorEgressSettings are both set. Using vpcEgress");
  }
  const vpcEgress = opts.vpcEgress ?? opts.vpcConnectorEgressSettings;
  const connector = opts.vpcConnector;
  const networkInterface = opts.networkInterface;

  if (connector !== undefined || vpcEgress !== undefined || networkInterface !== undefined) {
    const resetConnector = connector === null || connector instanceof ResetValue;
    const hasConnector = !!connector;
    const resetNetwork = networkInterface === null || networkInterface instanceof ResetValue;
    const hasNetwork = !!networkInterface && !resetNetwork;

    if (hasNetwork) {
      if (!networkInterface.network && !networkInterface.subnetwork) {
        throw new Error(
          "At least one of network or subnetwork must be specified in networkInterface."
        );
      }
    }

    // It's OK to reset one and set the other, that's just being pedantic while switching types.
    // But if you only use a reset value, that means you don't want VPC at all.
    if (hasNetwork && hasConnector) {
      throw new Error("Cannot set both vpcConnector and networkInterface");
    } else if ((resetConnector && !hasNetwork) || (resetNetwork && !hasConnector)) {
      endpoint.vpc = RESET_VALUE;
    } else {
      const vpc: ManifestEndpoint["vpc"] = {};
      convertIfPresent(vpc, opts, "connector", "vpcConnector");
      if (vpcEgress !== undefined) {
        vpc.egressSettings = vpcEgress;
      }
      convertIfPresent(vpc, opts, "networkInterfaces", "networkInterface", (a) => [a]);
      endpoint.vpc = vpc;
    }
  }
  convertIfPresent(
    endpoint,
    opts,
    "availableMemoryMb",
    "memory",
    (
      mem: MemoryOption | Expression<number> | ResetValue | null
    ): number | Expression<number> | null | ResetValue => {
      return typeof mem === "object" ? mem : MemoryOptionToMB[mem];
    }
  );
  convertIfPresent(endpoint, opts, "region", "region", (region) => {
    if (typeof region === "string") {
      return [region];
    }
    return region;
  });
  convertIfPresent(
    endpoint,
    opts,
    "secretEnvironmentVariables",
    "secrets",
    (secrets: SupportedSecretParam[]) =>
      secrets.map((secret) => ({
        key: typeof secret === "string" ? secret : secret.name,
      }))
  );

  return endpoint;
}

/**
 * The `vpc` of an endpoint built from the global options (`base`) and a
 * function's options (`specific`). A function that sets a connector or network
 * interfaces replaces the global network, and a function that sets an egress
 * setting replaces the global one, so a function can set either without
 * dropping the other. A function whose `vpc` is a reset value opts out of VPC.
 * @internal
 */
export function mergeVpc(
  base: ManifestEndpoint | undefined,
  specific: ManifestEndpoint | undefined
): Pick<ManifestEndpoint, "vpc"> {
  const baseVpc = base?.vpc;
  const specificVpc = specific?.vpc;
  if (specificVpc === undefined) {
    return baseVpc === undefined ? {} : { vpc: baseVpc };
  }
  if (baseVpc === undefined || baseVpc instanceof ResetValue || specificVpc instanceof ResetValue) {
    return { vpc: specificVpc };
  }

  const specificSetsNetwork =
    specificVpc.connector !== undefined || specificVpc.networkInterfaces !== undefined;
  const network = specificSetsNetwork ? specificVpc : baseVpc;
  const vpc: Exclude<ManifestEndpoint["vpc"], ResetValue | undefined> = {};
  if (network.connector !== undefined) {
    vpc.connector = network.connector;
  }
  if (network.networkInterfaces !== undefined) {
    vpc.networkInterfaces = network.networkInterfaces;
  }
  const egressSettings = specificVpc.egressSettings ?? baseVpc.egressSettings;
  if (egressSettings !== undefined) {
    vpc.egressSettings = egressSettings;
  }
  return { vpc };
}

/**
 * @hidden
 * @alpha
 */
export function __getSpec(): {
  globalOptions: GlobalOptions;
  params: ParamSpec<any>[];
} {
  return {
    globalOptions: getGlobalOptions(),
    params: declaredParams.map((p) => p.toSpec()),
  };
}
export { requiresRole } from "./security";
export type { Role } from "./security";
