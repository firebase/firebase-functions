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

import { expect } from "chai";
import * as sinon from "sinon";
import * as testLab from "../../../src/v2/providers/testLab";
import * as v1TestLab from "../../../src/v1/providers/testLab";
import * as options from "../../../src/v2/options";
import { MINIMAL_V2_ENDPOINT } from "../../fixtures";
import { CloudEvent, onInit } from "../../../src/v2/core";

describe("onTestMatrixCompleted", () => {
  afterEach(() => {
    options.setGlobalOptions({});
  });

  it("should create a function with a handler", () => {
    const fn = testLab.onTestMatrixCompleted(() => 2);

    expect(fn.__endpoint).to.deep.eq({
      ...MINIMAL_V2_ENDPOINT,
      platform: "gcfv2",
      labels: {},
      eventTrigger: {
        eventType: testLab.eventType,
        eventFilters: {},
        retry: false,
      },
    });
    expect(fn.run(1 as any)).to.eq(2);
  });

  it("should create a function with opts and a handler", () => {
    options.setGlobalOptions({
      memory: "512MiB",
      region: "us-west1",
    });

    const fn = testLab.onTestMatrixCompleted(
      {
        region: "us-central1",
        retry: true,
      },
      () => 2
    );

    expect(fn.__endpoint).to.deep.eq({
      ...MINIMAL_V2_ENDPOINT,
      platform: "gcfv2",
      availableMemoryMb: 512,
      region: ["us-central1"],
      labels: {},
      eventTrigger: {
        eventType: testLab.eventType,
        eventFilters: {},
        retry: true,
      },
    });
    expect(fn.run(1 as any)).to.eq(2);
  });

  it("calls init function", async () => {
    const event: CloudEvent<string> = {
      specversion: "1.0",
      id: "id",
      source: "source",
      type: "type",
      time: "now",
      data: "data",
    };

    let hello;
    onInit(() => (hello = "world"));
    expect(hello).to.be.undefined;
    await testLab.onTestMatrixCompleted(() => null)(event);
    expect(hello).to.equal("world");
  });

  describe("v1-compatible getters", () => {
    afterEach(() => {
      delete process.env.GCLOUD_PROJECT;
      sinon.restore();
    });

    it("should lazily construct a v1 TestMatrix and EventContext for FINISHED events", async () => {
      let capturedEvent: any;
      const func = testLab.onTestMatrixCompleted((e) => {
        capturedEvent = e;
      });

      const raw: CloudEvent<testLab.TestMatrixCompletedData> = {
        specversion: "1.0",
        id: "testlab-event-1",
        source: "//firebasetestlab.googleapis.com/projects/my-testlab-project",
        subject: "testMatrices/matrix-sur9cimsnwbba",
        type: testLab.eventType,
        time: "2026-03-20T12:00:00.000Z",
        data: {
          testMatrixId: "matrix-sur9cimsnwbba",
          createTime: "2026-03-20T11:55:00.000Z",
          state: "FINISHED",
          outcomeSummary: "SUCCESS",
          invalidMatrixDetails: "",
          resultStorage: {
            toolResultsHistory: "projects/my-testlab-project/histories/bh.2ea00901c74a5184",
            toolResultsExecution:
              "projects/my-testlab-project/histories/bh.2ea00901c74a5184/executions/5653968895969621153",
            resultsUri:
              "https://console.firebase.google.com/project/my-testlab-project/testlab/histories/bh.2ea00901c74a5184/matrices/5653968895969621153",
            gcsPath: "gs://my-testlab-project-bucket/run-1",
          },
          clientInfo: {
            client: "gcloud",
            details: {
              "Cloud SDK Version": "450.0.0",
              testId: "integration-42",
            },
          },
        },
      };

      await func(raw);

      const descriptor = Object.getOwnPropertyDescriptor(capturedEvent, "testMatrix");
      expect(descriptor?.value).to.be.undefined;
      expect(typeof descriptor?.get).to.equal("function");

      const matrix = capturedEvent.testMatrix;
      expect(matrix).to.be.instanceOf(v1TestLab.TestMatrix);
      expect(matrix.resultStorage).to.be.instanceOf(v1TestLab.ResultStorage);
      expect(matrix.clientInfo).to.be.instanceOf(v1TestLab.ClientInfo);
      expect(capturedEvent.testMatrix).to.equal(matrix);

      expect(matrix).to.deep.equal({
        testMatrixId: "matrix-sur9cimsnwbba",
        createTime: "2026-03-20T11:55:00.000Z",
        state: "FINISHED",
        outcomeSummary: "SUCCESS",
        invalidMatrixDetails: undefined,
        resultStorage: {
          gcsPath: "gs://my-testlab-project-bucket/run-1",
          toolResultsHistoryId: "bh.2ea00901c74a5184",
          toolResultsExecutionId: "5653968895969621153",
          resultsUrl:
            "https://console.firebase.google.com/project/my-testlab-project/testlab/histories/bh.2ea00901c74a5184/matrices/5653968895969621153",
        },
        clientInfo: {
          name: "gcloud",
          details: {
            "Cloud SDK Version": "450.0.0",
            testId: "integration-42",
          },
        },
      });

      expect(capturedEvent.context).to.deep.equal({
        eventId: "testlab-event-1",
        timestamp: "2026-03-20T12:00:00.000Z",
        eventType: "google.testing.testMatrix.complete",
        resource: {
          service: "testing.googleapis.com",
          name: "projects/my-testlab-project/testMatrices/matrix-sur9cimsnwbba",
        },
        params: {
          matrix: "matrix-sur9cimsnwbba",
        },
      });
    });

    it("should not construct V1 TestMatrix until testMatrix property is accessed", async () => {
      const testMatrixSpy = sinon.spy(v1TestLab, "TestMatrix");
      const raw: CloudEvent<testLab.TestMatrixCompletedData> = {
        specversion: "1.0",
        id: "lazy-event-http",
        source: "//firebasetestlab.googleapis.com/projects/lazy-project",
        subject: "testMatrices/matrix-lazy-1",
        type: testLab.eventType,
        time: "2026-03-20T12:00:00.000Z",
        data: {
          testMatrixId: "matrix-lazy-1",
          createTime: "2026-03-20T12:00:00.000Z",
          state: "FINISHED",
          outcomeSummary: "SUCCESS",
          invalidMatrixDetails: "",
          resultStorage: {
            gcsPath: "gs://lazy-bucket/out",
            resultsUri: "",
            toolResultsHistory: "",
            toolResultsExecution: "",
          },
          clientInfo: { client: "gcloud", details: {} },
        },
      };

      let capturedEvent: any;
      const func = testLab.onTestMatrixCompleted((e) => {
        capturedEvent = e;
        return e.data.testMatrixId;
      });

      expect(await func(raw)).to.equal("matrix-lazy-1");
      expect(testMatrixSpy.callCount).to.equal(0);
      expect(Object.getOwnPropertyDescriptor(capturedEvent, "testMatrix")?.enumerable).to.be.false;
      expect(Object.getOwnPropertyDescriptor(capturedEvent, "context")?.enumerable).to.be.false;
      expect(Object.keys(capturedEvent)).to.not.include("testMatrix");
      expect(Object.keys(capturedEvent)).to.not.include("context");
      const spreadEvent = { ...capturedEvent };
      expect(spreadEvent).to.not.have.property("testMatrix");
      expect(spreadEvent).to.not.have.property("context");
      expect(JSON.parse(JSON.stringify(capturedEvent))).to.not.have.property("testMatrix");
      expect(testMatrixSpy.callCount).to.equal(0);

      const firstHttpMatrix = capturedEvent.testMatrix;
      expect(testMatrixSpy.callCount).to.equal(1);
      expect(firstHttpMatrix).to.be.instanceOf(v1TestLab.TestMatrix);
      expect(firstHttpMatrix.resultStorage.gcsPath).to.equal("gs://lazy-bucket/out");
      expect(capturedEvent.testMatrix).to.equal(firstHttpMatrix);
      expect(testMatrixSpy.callCount).to.equal(1);
    });

    it("should handle INVALID matrices with unset optional fields and destructuring with opts", async () => {
      let destructuredMatrix: v1TestLab.TestMatrix | undefined;
      let destructuredContext: any;
      const func = testLab.onTestMatrixCompleted(
        { region: "us-central1" },
        ({ testMatrix, context }) => {
          destructuredMatrix = testMatrix;
          destructuredContext = context;
        }
      );

      process.env.GCLOUD_PROJECT = "fallback-project";
      const raw: CloudEvent<testLab.TestMatrixCompletedData> = {
        specversion: "1.0",
        id: "testlab-event-invalid",
        source: "//firebasetestlab.googleapis.com",
        subject: "testMatrices/matrix-invalid-99",
        type: testLab.eventType,
        time: "2026-03-20T13:00:00.000Z",
        data: {
          testMatrixId: "",
          createTime: "2026-03-20T12:59:00.000Z",
          state: "INVALID",
          outcomeSummary: "OUTCOME_SUMMARY_UNSPECIFIED",
          invalidMatrixDetails: "INVALID_INPUT_APK",
          resultStorage: {
            toolResultsHistory: "",
            toolResultsExecution: "",
            resultsUri: "",
            gcsPath: "gs://fallback-bucket/invalid",
          },
          clientInfo: {
            client: "firebase-cli",
            details: {},
          },
        },
      };

      await func(raw);

      expect(destructuredMatrix).to.be.instanceOf(v1TestLab.TestMatrix);
      expect(destructuredMatrix?.testMatrixId).to.equal("matrix-invalid-99");
      expect(destructuredMatrix?.state).to.equal("INVALID");
      expect(destructuredMatrix?.outcomeSummary).to.be.undefined;
      expect(destructuredMatrix?.invalidMatrixDetails).to.equal("INVALID_INPUT_APK");
      expect(destructuredMatrix?.resultStorage).to.deep.equal({
        gcsPath: "gs://fallback-bucket/invalid",
        toolResultsHistoryId: undefined,
        toolResultsExecutionId: undefined,
        resultsUrl: undefined,
      });
      expect(destructuredMatrix?.clientInfo).to.deep.equal({
        name: "firebase-cli",
        details: {},
      });
      expect(destructuredContext).to.deep.equal({
        eventId: "testlab-event-invalid",
        timestamp: "2026-03-20T13:00:00.000Z",
        eventType: "google.testing.testMatrix.complete",
        resource: {
          service: "testing.googleapis.com",
          name: "projects/fallback-project/testMatrices/matrix-invalid-99",
        },
        params: {
          matrix: "matrix-invalid-99",
        },
      });
    });

    it("should handle unset proto3 optional fields, null/undefined data, and malformed fields", async () => {
      let captured: any;
      const func = testLab.onTestMatrixCompleted((e) => {
        captured = e;
      });

      await func({
        specversion: "1.0",
        id: "event-unset-fields",
        source: "//firebasetestlab.googleapis.com/projects/unset-proj",
        subject: "testMatrices/matrix-unset-1",
        type: testLab.eventType,
        time: "2026-03-20T15:00:00.000Z",
        data: {
          testMatrixId: "matrix-unset-1",
          createTime: "2026-03-20T14:58:00.000Z",
          state: "TEST_STATE_UNSPECIFIED",
          outcomeSummary: "OUTCOME_SUMMARY_UNSPECIFIED",
          invalidMatrixDetails: "INVALID_MATRIX_DETAILS_UNSPECIFIED",
          resultStorage: undefined,
          clientInfo: undefined,
        },
      });

      expect(captured.testMatrix).to.be.instanceOf(v1TestLab.TestMatrix);
      expect(captured.testMatrix.state).to.be.undefined;
      expect(captured.testMatrix.outcomeSummary).to.be.undefined;
      expect(captured.testMatrix.invalidMatrixDetails).to.be.undefined;
      expect(captured.testMatrix.resultStorage).to.be.instanceOf(v1TestLab.ResultStorage);
      expect(captured.testMatrix.resultStorage).to.deep.equal({
        gcsPath: undefined,
        toolResultsHistoryId: undefined,
        toolResultsExecutionId: undefined,
        resultsUrl: undefined,
      });
      expect(captured.testMatrix.clientInfo).to.be.instanceOf(v1TestLab.ClientInfo);
      expect(captured.testMatrix.clientInfo).to.deep.equal({
        name: "",
        details: {},
      });

      await func({
        specversion: "1.0",
        id: "event-no-details",
        source: "//firebasetestlab.googleapis.com/projects/unset-proj",
        subject: "testMatrices/matrix-no-details",
        type: testLab.eventType,
        time: "2026-03-20T15:01:00.000Z",
        data: {
          testMatrixId: "matrix-no-details",
          createTime: "2026-03-20T15:00:00.000Z",
          state: "FINISHED",
          clientInfo: { client: "web-console", details: undefined },
        },
      });
      expect(captured.testMatrix.clientInfo).to.deep.equal({
        name: "web-console",
        details: {},
      });

      await func({
        specversion: "1.0",
        id: "event-null-data",
        source: "//firebasetestlab.googleapis.com/projects/null-proj",
        subject: "testMatrices/matrix-from-subject",
        type: testLab.eventType,
        time: "2026-03-20T15:02:00.000Z",
        data: null,
      });
      expect(captured.testMatrix).to.be.instanceOf(v1TestLab.TestMatrix);
      expect(captured.testMatrix.testMatrixId).to.equal("matrix-from-subject");

      await func({
        specversion: "1.0",
        id: "event-malformed-types",
        source: 123 as any,
        subject: 456 as any,
        type: testLab.eventType,
        time: "2026-03-20T15:03:00.000Z",
        data: {
          testMatrixId: 789,
          resultStorage: {
            toolResultsHistory: 111,
            toolResultsExecution: 222,
          },
          clientInfo: {
            client: "malformed-client",
            details: "not-an-object",
          },
        },
      });
      expect(captured.testMatrix.testMatrixId).to.be.undefined;
      expect(captured.testMatrix.clientInfo.details).to.deep.equal({});
      expect(captured.context.resource.name).to.equal("");
      expect(captured.context.params).to.deep.equal({});
    });

    it("should fall back to event.subject or empty string when project ID is missing", async () => {
      delete process.env.GCLOUD_PROJECT;
      let captured: any;
      const func = testLab.onTestMatrixCompleted((e) => {
        captured = e;
      });

      await func({
        specversion: "1.0",
        id: "event-no-project",
        source: "//firebasetestlab.googleapis.com",
        subject: "testMatrices/matrix-no-proj",
        type: testLab.eventType,
        time: "2026-03-20T16:00:00.000Z",
        data: { testMatrixId: "matrix-no-proj" },
      });
      expect(captured.context.resource).to.deep.equal({
        service: "testing.googleapis.com",
        name: "testMatrices/matrix-no-proj",
      });
      expect(captured.context.params).to.deep.equal({ matrix: "matrix-no-proj" });

      await func({
        specversion: "1.0",
        id: "event-no-subject",
        source: "//firebasetestlab.googleapis.com",
        type: testLab.eventType,
        time: "2026-03-20T16:01:00.000Z",
        data: {},
      });
      expect(captured.context.resource.name).to.equal("");
      expect(captured.context.params).to.deep.equal({});
    });

    it("should handle frozen and null/undefined inputs in func(raw)", async () => {
      const func = testLab.onTestMatrixCompleted(({ testMatrix, context }) => ({
        id: testMatrix.testMatrixId,
        resourceName: context.resource.name,
      }));

      const frozenRaw = Object.freeze({
        specversion: "1.0" as const,
        id: "frozen-raw-id",
        source: "//firebasetestlab.googleapis.com/projects/frozen-proj",
        subject: "testMatrices/matrix-frozen-raw",
        type: testLab.eventType,
        time: "2026-03-20T17:00:00.000Z",
        data: Object.freeze({
          testMatrixId: "matrix-frozen-raw",
          createTime: "2026-03-20T16:55:00.000Z",
          state: "FINISHED" as const,
          outcomeSummary: "SUCCESS" as const,
          invalidMatrixDetails: "",
          resultStorage: {
            toolResultsHistory: "",
            toolResultsExecution: "",
            resultsUri: "",
            gcsPath: "",
          },
          clientInfo: { client: "frozen-cli", details: {} },
        }),
      });
      expect(await func(frozenRaw)).to.deep.equal({
        id: "matrix-frozen-raw",
        resourceName: "projects/frozen-proj/testMatrices/matrix-frozen-raw",
      });

      const passthrough = testLab.onTestMatrixCompleted((ev: any) => ev);
      expect(await passthrough(null)).to.be.null;
      expect(await passthrough(undefined)).to.be.undefined;
    });
  });
});
