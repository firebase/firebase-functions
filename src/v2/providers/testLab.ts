// The MIT License (MIT)
//
// Copyright (c) 2022 Firebase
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

import { withInit } from "../../common/onInit";
import { initV2Endpoint, ManifestEndpoint } from "../../runtime/manifest";
import { TestMatrix as V1TestMatrix } from "../../v1/providers/testLab";
import { addV1Compat, V1Compat } from "../compat";
import { CloudEvent, CloudFunction } from "../core";
import { EventHandlerOptions, getGlobalOptions, optionsToEndpoint } from "../options";
import { wrapTraceContext } from "../trace";

/** @internal */
export const eventType = "google.firebase.testlab.testMatrix.v1.completed";

const TEST_LAB_V1_EVENT_TYPE = "google.testing.testMatrix.complete";
const TEST_LAB_V1_SERVICE = "testing.googleapis.com";
const PROJECT_ID_REGEX = /(?:^|\/)projects\/([^/]+)/;
const SUBJECT_MATRIX_ID_REGEX = /^testMatrices\/(.+)$/;
const TOOL_RESULTS_HISTORY_REGEX = /^projects\/[^/]+\/histories\/(.+)$/;
const TOOL_RESULTS_EXECUTION_REGEX = /^projects\/[^/]+\/histories\/[^/]+\/executions\/(.+)$/;

/** Possible test states for a test matrix. */
export type TestState =
  /** The default value. This value is used if the state is omitted. */
  | "TEST_STATE_UNSPECIFIED"

  /** The test matrix is being validated. */
  | "VALIDATING"

  /** The test matrix is waiting for resources to become available. */
  | "PENDING"

  /** The test matrix has completed normally. */
  | "FINISHED"

  /** The test matrix has completed because of an infrastructure failure. */
  | "ERROR"

  /** The test matrix was not run because the provided inputs are not valid. */
  | "INVALID";

/** Outcome summary for a finished test matrix. */
export type OutcomeSummary =
  /** The default value. This value is used if the state is omitted. */
  | "OUTCOME_SUMMARY_UNSPECIFIED"

  /**
   * The test matrix run was successful, for instance:
   * - All test cases passed.
   * - No crash of the application under test was detected.
   */
  | "SUCCESS"

  /**
   * A run failed, for instance:
   * - One or more test case failed.
   * - A test timed out.
   * - The application under test crashed.
   */
  | "FAILURE"

  /**
   * Something unexpected happened. The test run should still be considered
   * unsuccessful but this is likely a transient problem and re-running the
   * test might be successful.
   */
  | "INCONCLUSIVE"

  /** All tests were skipped. */
  | "SKIPPED";

/** Locations where test results are stored. */
export interface ResultStorage {
  /**
   * Tool Results history resource containing test results. Format is
   * `projects/{project_id}/histories/{history_id}`.
   * See https://firebase.google.com/docs/test-lab/reference/toolresults/rest
   * for more information.
   */
  toolResultsHistory: string;

  /**
   * Tool Results execution resource containing test results. Format is
   * `projects/{project_id}/histories/{history_id}/executions/{execution_id}`.
   * Optional, can be omitted in erroneous test states.
   * See https://firebase.google.com/docs/test-lab/reference/toolresults/rest
   * for more information.
   */
  toolResultsExecution: string;

  /** URI to the test results in the Firebase Web Console. */
  resultsUri: string;

  /**
   * Location in Google Cloud Storage where test results are written to.
   * In the form "gs://bucket/path/to/somewhere".
   */
  gcsPath: string;
}

/** Information about the client which invoked the test. */
export interface ClientInfo {
  /** Client name, such as "gcloud". */
  client: string;

  /** Map of detailed information about the client. */
  details: Record<string, string>;
}

/** The data within all Firebase test matrix completed events. */
export interface TestMatrixCompletedData {
  /** Time the test matrix was created. */
  createTime: string;

  /** State of the test matrix. */
  state: TestState;

  /**
   * Code that describes why the test matrix is considered invalid. Only set for
   * matrices in the INVALID state.
   */
  invalidMatrixDetails: string;

  /** Outcome summary of the test matrix. */
  outcomeSummary: OutcomeSummary;

  /** Locations where test results are stored. */
  resultStorage: ResultStorage;

  /** Information provided by the client that created the test matrix. */
  clientInfo: ClientInfo;

  /** ID of the test matrix this event belongs to. */
  testMatrixId: string;
}

function extractMatrixId(event: CloudEvent<TestMatrixCompletedData>): string | undefined {
  const rawData = event.data;
  const dataId =
    rawData && typeof rawData === "object" && typeof rawData.testMatrixId === "string"
      ? rawData.testMatrixId
      : undefined;
  if (dataId) {
    return dataId;
  }
  const subject = event.subject;
  const match = typeof subject === "string" ? subject.match(SUBJECT_MATRIX_ID_REGEX) : null;
  return match ? match[1] : undefined;
}

function extractProjectId(source?: string): string | undefined {
  const match = typeof source === "string" ? source.match(PROJECT_ID_REGEX) : null;
  return match ? match[1] : process.env.GCLOUD_PROJECT;
}

function getV1Context(event: CloudEvent<TestMatrixCompletedData>) {
  const matrixId = extractMatrixId(event);
  const projectId = extractProjectId(event.source);
  const resourceName =
    projectId && matrixId
      ? `projects/${projectId}/testMatrices/${matrixId}`
      : typeof event.subject === "string"
      ? event.subject
      : "";

  return {
    eventId: event.id,
    timestamp: event.time,
    eventType: TEST_LAB_V1_EVENT_TYPE,
    resource: {
      service: TEST_LAB_V1_SERVICE,
      name: resourceName,
    },
    params: matrixId ? { matrix: matrixId } : {},
  };
}

function toV1TestMatrix(event: CloudEvent<TestMatrixCompletedData>): V1TestMatrix {
  const rawData = event.data;
  const data = (
    rawData && typeof rawData === "object" ? rawData : {}
  ) as Partial<TestMatrixCompletedData>;
  const rawResultStorage = data.resultStorage;
  const rs =
    rawResultStorage && typeof rawResultStorage === "object" ? rawResultStorage : undefined;
  const rawClientInfo = data.clientInfo;
  const ci = rawClientInfo && typeof rawClientInfo === "object" ? rawClientInfo : undefined;
  const rawDetails = ci?.details;

  const rawHistory = rs?.toolResultsHistory;
  const rawExecution = rs?.toolResultsExecution;
  const historyMatch =
    typeof rawHistory === "string" ? rawHistory.match(TOOL_RESULTS_HISTORY_REGEX) : null;
  const executionMatch =
    typeof rawExecution === "string" ? rawExecution.match(TOOL_RESULTS_EXECUTION_REGEX) : null;
  const outcomeSummary = data.outcomeSummary;
  const invalidMatrixDetails = data.invalidMatrixDetails;

  return new V1TestMatrix({
    testMatrixId: extractMatrixId(event),
    timestamp: data.createTime,
    state: data.state,
    outcomeSummary:
      outcomeSummary && outcomeSummary !== "OUTCOME_SUMMARY_UNSPECIFIED"
        ? outcomeSummary
        : undefined,
    invalidMatrixDetails:
      invalidMatrixDetails && invalidMatrixDetails !== "INVALID_MATRIX_DETAILS_UNSPECIFIED"
        ? invalidMatrixDetails
        : undefined,
    resultStorage: rs
      ? {
          ...(rs.gcsPath ? { googleCloudStorage: { gcsPath: rs.gcsPath } } : {}),
          ...(historyMatch ? { toolResultsHistory: { historyId: historyMatch[1] } } : {}),
          ...(executionMatch ? { toolResultsExecution: { executionId: executionMatch[1] } } : {}),
          ...(rs.resultsUri ? { resultsUrl: rs.resultsUri } : {}),
        }
      : undefined,
    clientInfo: ci
      ? {
          name: ci.client,
          clientInfoDetails:
            rawDetails && typeof rawDetails === "object"
              ? Object.entries(rawDetails).map(([key, value]) => ({ key, value }))
              : undefined,
        }
      : undefined,
  });
}

const V1_COMPAT_GETTER = Symbol("firebase.functions.v2.testLab.v1CompatGetter");

interface V1CompatGetter<T> {
  (): T;
  [V1_COMPAT_GETTER]?: boolean;
}

/**
 * Event handler which triggers when a Firebase test matrix completes.
 *
 * @param handler - Event handler which is run every time a Firebase test matrix completes.
 * @returns A Cloud Function that you can export and deploy.
 * @alpha
 */
export function onTestMatrixCompleted(
  handler: (
    event: CloudEvent<TestMatrixCompletedData> & V1Compat<"testMatrix", V1TestMatrix>
  ) => any | Promise<any>
): CloudFunction<CloudEvent<TestMatrixCompletedData>>;

/**
 * Event handler which triggers when a Firebase test matrix completes.
 *
 * @param handler - Event handler which is run every time a Firebase test matrix completes.
 * @returns A Cloud Function that you can export and deploy.
 * @alpha
 */
export function onTestMatrixCompleted(
  handler: (event: CloudEvent<TestMatrixCompletedData>) => any | Promise<any>
): CloudFunction<CloudEvent<TestMatrixCompletedData>>;

/**
 * Event handler which triggers when a Firebase test matrix completes.
 *
 * @param opts - Options that can be set on an individual event-handling function.
 * @param handler - Event handler which is run every time a Firebase test matrix completes.
 * @returns A Cloud Function that you can export and deploy.
 * @alpha
 */
export function onTestMatrixCompleted(
  opts: EventHandlerOptions,
  handler: (
    event: CloudEvent<TestMatrixCompletedData> & V1Compat<"testMatrix", V1TestMatrix>
  ) => any | Promise<any>
): CloudFunction<CloudEvent<TestMatrixCompletedData>>;

/**
 * Event handler which triggers when a Firebase test matrix completes.
 *
 * @param opts - Options that can be set on an individual event-handling function.
 * @param handler - Event handler which is run every time a Firebase test matrix completes.
 * @returns A Cloud Function that you can export and deploy.
 * @alpha
 */
export function onTestMatrixCompleted(
  opts: EventHandlerOptions,
  handler: (event: CloudEvent<TestMatrixCompletedData>) => any | Promise<any>
): CloudFunction<CloudEvent<TestMatrixCompletedData>>;

/**
 * Event handler which triggers when a Firebase test matrix completes.
 *
 * @param optsOrHandler - Options or an event handler.
 * @param handler - Event handler which is run every time a Firebase test matrix completes.
 * @returns A Cloud Function that you can export and deploy.
 * @alpha
 */
export function onTestMatrixCompleted(
  optsOrHandler: EventHandlerOptions | ((event: any) => any | Promise<any>),
  handler?: (event: any) => any | Promise<any>
): CloudFunction<CloudEvent<TestMatrixCompletedData>> {
  if (typeof optsOrHandler === "function") {
    handler = optsOrHandler as (event: any) => any | Promise<any>;
    optsOrHandler = {};
  }

  const baseOpts = optionsToEndpoint(getGlobalOptions());
  const specificOpts = optionsToEndpoint(optsOrHandler, "event");

  const wrappedHandler = wrapTraceContext(withInit(handler));
  const func: any = (raw: CloudEvent<unknown>) => {
    if (!raw || typeof raw !== "object") {
      return wrappedHandler(raw);
    }
    const event = (
      Object.isExtensible(raw)
        ? raw
        : Object.create(Object.getPrototypeOf(raw), Object.getOwnPropertyDescriptors(raw))
    ) as CloudEvent<TestMatrixCompletedData>;
    const patchedEvent = addV1Compat(event, {
      context: () => getV1Context(event),
      testMatrix: () => toV1TestMatrix(event),
    });
    return wrappedHandler(patchedEvent);
  };

  func.run = (event: CloudEvent<TestMatrixCompletedData>) => {
    if (!event || typeof event !== "object") {
      return handler(event);
    }
    const ctxDesc = Object.getOwnPropertyDescriptor(event, "context");
    const matrixDesc = Object.getOwnPropertyDescriptor(event, "testMatrix");
    const isSdkCtx = Boolean(
      (ctxDesc?.get as V1CompatGetter<ReturnType<typeof getV1Context>> | undefined)?.[
        V1_COMPAT_GETTER
      ]
    );
    const isSdkMatrix = Boolean(
      (matrixDesc?.get as V1CompatGetter<V1TestMatrix> | undefined)?.[V1_COMPAT_GETTER]
    );
    const needsContext = !ctxDesc || isSdkCtx;
    const needsTestMatrix = !matrixDesc || isSdkMatrix;
    if (!needsContext && !needsTestMatrix) {
      return handler(event);
    }
    const canDefineInPlace =
      Object.isExtensible(event) &&
      (!needsContext || !ctxDesc || ctxDesc.configurable) &&
      (!needsTestMatrix || !matrixDesc || matrixDesc.configurable);
    let target: CloudEvent<TestMatrixCompletedData>;
    if (canDefineInPlace) {
      target = event;
    } else {
      const descriptors = Object.getOwnPropertyDescriptors(event);
      if (needsContext) {
        delete descriptors.context;
      }
      if (needsTestMatrix) {
        delete descriptors.testMatrix;
      }
      target = Object.create(Object.getPrototypeOf(event), descriptors);
    }
    if (needsContext) {
      let memoizedContext: ReturnType<typeof getV1Context> | undefined;
      const ctxGetter: V1CompatGetter<ReturnType<typeof getV1Context>> = () => {
        if (!memoizedContext) {
          memoizedContext = getV1Context(target);
        }
        return memoizedContext;
      };
      ctxGetter[V1_COMPAT_GETTER] = true;
      Object.defineProperty(target, "context", {
        get: ctxGetter,
        configurable: true,
      });
    }
    if (needsTestMatrix) {
      let memoizedMatrix: V1TestMatrix | undefined;
      const matrixGetter: V1CompatGetter<V1TestMatrix> = () => {
        if (!memoizedMatrix) {
          memoizedMatrix = toV1TestMatrix(target);
        }
        return memoizedMatrix;
      };
      matrixGetter[V1_COMPAT_GETTER] = true;
      Object.defineProperty(target, "testMatrix", {
        get: matrixGetter,
        configurable: true,
      });
    }
    return handler(target);
  };

  const ep: ManifestEndpoint = {
    ...initV2Endpoint(getGlobalOptions(), optsOrHandler),
    platform: "gcfv2",
    ...baseOpts,
    ...specificOpts,
    labels: {
      ...baseOpts?.labels,
      ...specificOpts?.labels,
    },
    eventTrigger: {
      eventType,
      eventFilters: {},
      retry: optsOrHandler.retry ?? false,
    },
  };
  func.__endpoint = ep;

  return func;
}
