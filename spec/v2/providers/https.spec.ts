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

import * as debug from "../../../src/common/debug";
import * as options from "../../../src/v2/options";
import * as https from "../../../src/v2/providers/https";
import { expectedResponseHeaders, MockRequest } from "../../fixtures/mockrequest";
import { runHandler } from "../../helper";
import { expectType } from "../../common/metaprogramming";
import { FULL_ENDPOINT, MINIMAL_V2_ENDPOINT, FULL_OPTIONS, FULL_TRIGGER } from "./fixtures";
import { onInit } from "../../../src/v2/core";
import { Handler, Response as ExpressResponse } from "express";
import { genkit } from "genkit";
import {
  clearParams,
  defineBoolean,
  defineList,
  defineString,
  Expression,
} from "../../../src/params";
import { logger } from "../../../src/logger";

function request(args: {
  data?: any;
  auth?: Record<string, string>;
  headers?: Record<string, string>;
  method?: MockRequest["method"];
}): any {
  let headers: Record<string, string> = {};
  if (args.method !== "POST") {
    headers["content-type"] = "application/json";
  }
  headers = {
    ...headers,
    ...args.headers,
  };
  if (args.auth) {
    headers["authorization"] = `bearer ignored.${Buffer.from(
      JSON.stringify(args.auth),
      "utf-8"
    ).toString("base64")}.ignored`;
  }
  const ret = new MockRequest({ data: args.data || {} }, headers);
  ret.method = args.method || "POST";
  return ret;
}

async function testWarningForCorsExpression(
  createFunc: (options: { cors: Expression<string[]> }) => https.HttpsFunction,
  origin: string
) {
  const loggerSpy = sinon.spy(logger, "warn");
  const projectId = defineString("PROJECT_ID");

  try {
    process.env.PROJECT_ID = "test-project";
    process.env.FUNCTIONS_CONTROL_API = "true";

    const corsExpression = projectId.equals("test-project").thenElse([origin], []);
    const func = createFunc({ cors: corsExpression });

    const req = request({
      headers: {
        referrer: origin,
        "content-type": "application/json",
        origin: origin,
      },
      method: "OPTIONS",
    });

    const response = await runHandler(func, req);

    expect(response.status).to.equal(204);
    expect(loggerSpy.called).to.be.false;
  } finally {
    delete process.env.PROJECT_ID;
    delete process.env.FUNCTIONS_CONTROL_API;
    clearParams();
    loggerSpy.restore();
  }
}

describe("onRequest", () => {
  beforeEach(() => {
    options.setGlobalOptions({});
    process.env.GCLOUD_PROJECT = "aProject";
  });

  afterEach(() => {
    options.setGlobalOptions({});
    delete process.env.GCLOUD_PROJECT;
  });

  it("should return a minimal trigger/endpoint with appropriate values", () => {
    const result = https.onRequest((req, res) => {
      res.send(200);
    });

    expect(result.__trigger).to.deep.equal({
      platform: "gcfv2",
      httpsTrigger: {
        allowInsecure: false,
      },
      labels: {},
    });

    expect(result.__endpoint).to.deep.equal({
      ...MINIMAL_V2_ENDPOINT,
      platform: "gcfv2",
      httpsTrigger: {},
      labels: {},
    });
  });

  it("should reset secrets when none are declared", () => {
    const handler = (req: unknown, res: { send: (code: number) => void }) => {
      res.send(200);
    };
    const withoutSecrets = https.onRequest(handler);
    const withSecrets = https.onRequest({ secrets: ["API_KEY"] }, handler);
    const preserved = https.onRequest({ preserveExternalChanges: true }, handler);

    expect(withoutSecrets.__endpoint.secretEnvironmentVariables).to.equal(options.RESET_VALUE);
    expect(withSecrets.__endpoint.secretEnvironmentVariables).to.deep.equal([{ key: "API_KEY" }]);
    expect(preserved.__endpoint).not.to.have.property("secretEnvironmentVariables");
  });

  it("should create a complex trigger/endpoint with appropriate values", () => {
    const result = https.onRequest(
      {
        ...FULL_OPTIONS,
        region: ["us-west1", "us-central1"],
        invoker: ["service-account1@", "service-account2@"],
      },
      (req, res) => {
        res.send(200);
      }
    );

    expect(result.__trigger).to.deep.equal({
      ...FULL_TRIGGER,
      httpsTrigger: {
        allowInsecure: false,
        invoker: ["service-account1@", "service-account2@"],
      },
      regions: ["us-west1", "us-central1"],
    });

    expect(result.__endpoint).to.deep.equal({
      ...FULL_ENDPOINT,
      platform: "gcfv2",
      httpsTrigger: {
        invoker: ["service-account1@", "service-account2@"],
      },
      region: ["us-west1", "us-central1"],
    });
  });

  it("should merge options and globalOptions", () => {
    options.setGlobalOptions({
      concurrency: 20,
      region: "europe-west1",
      minInstances: 1,
      invoker: "public",
    });

    const result = https.onRequest(
      {
        region: ["us-west1", "us-central1"],
        minInstances: 3,
        invoker: "private",
      },
      (req, res) => {
        res.send(200);
      }
    );

    expect(result.__trigger).to.deep.equal({
      platform: "gcfv2",
      httpsTrigger: {
        allowInsecure: false,
        invoker: ["private"],
      },
      concurrency: 20,
      minInstances: 3,
      regions: ["us-west1", "us-central1"],
      labels: {},
    });

    expect(result.__endpoint).to.deep.equal({
      ...MINIMAL_V2_ENDPOINT,
      platform: "gcfv2",
      httpsTrigger: {
        invoker: ["private"],
      },
      concurrency: 20,
      minInstances: 3,
      region: ["us-west1", "us-central1"],
      labels: {},
    });
  });

  it("should take globalOptions invoker", () => {
    options.setGlobalOptions({
      invoker: "private",
    });

    const result = https.onRequest((req, res) => {
      res.send();
    });

    expect(result.__trigger).to.deep.eq({
      platform: "gcfv2",
      httpsTrigger: {
        allowInsecure: false,
        invoker: ["private"],
      },
      labels: {},
    });
    expect(result.__endpoint).to.deep.equal({
      ...MINIMAL_V2_ENDPOINT,
      platform: "gcfv2",
      httpsTrigger: {
        invoker: ["private"],
      },
      labels: {},
    });
  });

  it("should be an express handler", async () => {
    const func = https.onRequest((req, res) => {
      res.send("Works");
    });

    const req = request({ headers: { origin: "example.com" } });
    const resp = await runHandler(func, req);
    expect(resp.body).to.equal("Works");
  });

  it("should enforce CORS options", async () => {
    const func = https.onRequest({ cors: "example.com" }, () => {
      throw new Error("Should not reach here for OPTIONS preflight");
    });

    const req = request({
      headers: {
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "origin",
        origin: "example.com",
      },
      method: "OPTIONS",
    });

    const resp = await runHandler(func, req);
    expect(resp.status).to.equal(204);
    expect(resp.body).to.be.undefined;
    expect(resp.headers).to.deep.equal({
      "Access-Control-Allow-Methods": "GET,HEAD,PUT,PATCH,POST,DELETE",
      "Access-Control-Allow-Origin": "example.com",
      "Content-Length": "0",
      Vary: "Origin, Access-Control-Request-Headers",
    });
  });

  it("should allow cors params", async () => {
    const origins = defineList("ORIGINS");

    try {
      process.env.ORIGINS = '["example.com","example2.com"]';
      const func = https.onRequest(
        {
          cors: origins,
        },
        (req, res) => {
          res.send("42");
        }
      );
      const req = request({
        headers: {
          referrer: "example.com",
          "content-type": "application/json",
          origin: "example.com",
        },
        method: "OPTIONS",
      });

      const response = await runHandler(func, req);

      expect(response.status).to.equal(204);
      expect(response.headers).to.deep.equal({
        "Access-Control-Allow-Origin": "example.com",
        "Access-Control-Allow-Methods": "GET,HEAD,PUT,PATCH,POST,DELETE",
        "Content-Length": "0",
        Vary: "Origin, Access-Control-Request-Headers",
      });
    } finally {
      delete process.env.ORIGINS;
      clearParams();
    }
  });

  it("should add CORS headers if debug feature is enabled", async () => {
    sinon.stub(debug, "isDebugFeatureEnabled").withArgs("enableCors").returns(true);

    const func = https.onRequest(() => {
      throw new Error("Should not reach here for OPTIONS preflight");
    });

    const req = request({
      headers: {
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "origin",
        origin: "localhost",
      },
      method: "OPTIONS",
    });

    const resp = await runHandler(func, req);
    expect(resp.status).to.equal(204);
    expect(resp.body).to.be.undefined;
    expect(resp.headers).to.deep.equal({
      "Access-Control-Allow-Methods": "GET,HEAD,PUT,PATCH,POST,DELETE",
      "Access-Control-Allow-Origin": "localhost",
      "Content-Length": "0",
      Vary: "Origin, Access-Control-Request-Headers",
    });

    sinon.restore();
  });

  it("should NOT add CORS headers if debug feature is enabled and cors has value false", async () => {
    sinon.stub(debug, "isDebugFeatureEnabled").withArgs("enableCors").returns(true);

    const func = https.onRequest({ cors: false }, (req, res) => {
      res.status(200).send("Good");
    });

    const req = request({
      headers: {
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "origin",
        origin: "example.com",
      },
      method: "OPTIONS",
    });

    const resp = await runHandler(func, req);
    expect(resp.status).to.equal(200);
    expect(resp.body).to.be.equal("Good");
    expect(resp.headers).to.deep.equal({});

    sinon.restore();
  });

  it("calls init function", async () => {
    const func = https.onRequest((req, res) => {
      res.status(200).send("Good");
    });
    const req = request({
      headers: {
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "origin",
        origin: "example.com",
      },
      method: "OPTIONS",
    });
    let hello;
    onInit(() => (hello = "world"));
    expect(hello).to.be.undefined;
    await runHandler(func, req);
    expect(hello).to.equal("world");
  });

  it("should not warn when using Expression-based cors config during deployment", async () => {
    await testWarningForCorsExpression(
      (opts) =>
        https.onRequest(opts, (req, res) => {
          res.send("42");
        }),
      "http://localhost:8000"
    );
  });

  it("should not crash when a string or list parameter is passed in", () => {
    const stringParam = defineString("ALLOWED_ORIGIN");
    const listParam = defineList("ALLOWED_ORIGINS");

    const funcString = https.onRequest({ cors: stringParam }, () => {});
    const funcList = https.onRequest({ cors: listParam }, () => {});

    expect(funcString).to.be.a("function");
    expect(funcList).to.be.a("function");
  });

  it("rejects timeoutSeconds above the 3600s HTTPS limit", () => {
    expect(() =>
      https.onRequest({ timeoutSeconds: 3601 }, (_req, res) => {
        res.end();
      })
    ).to.throw(/between 0 and 3600 for HTTPS and callable functions/);
  });
});

describe("onCall", () => {
  let origins: Expression<string[]>;
  beforeEach(() => {
    origins = defineList("ORIGINS");
    process.env.ORIGINS = '["example.com","example2.com"]';

    options.setGlobalOptions({});
    process.env.GCLOUD_PROJECT = "aProject";
  });

  afterEach(() => {
    delete process.env.GCLOUD_PROJECT;
    delete process.env.ORIGINS;
    clearParams();
  });

  it("should return a minimal trigger/endpoint with appropriate values", () => {
    const result = https.onCall(() => 42);

    expect(result.__trigger).to.deep.equal({
      platform: "gcfv2",
      httpsTrigger: {
        allowInsecure: false,
      },
      labels: {
        "deployment-callable": "true",
      },
    });

    expect(result.__endpoint).to.deep.equal({
      ...MINIMAL_V2_ENDPOINT,
      platform: "gcfv2",
      callableTrigger: {},
      labels: {},
    });
  });

  it("should create a complex trigger/endpoint with appropriate values", () => {
    const result = https.onCall(FULL_OPTIONS, () => 42);

    expect(result.__trigger).to.deep.equal({
      ...FULL_TRIGGER,
      httpsTrigger: {
        allowInsecure: false,
      },
      labels: {
        ...FULL_TRIGGER.labels,
        "deployment-callable": "true",
      },
    });

    expect(result.__endpoint).to.deep.equal({
      ...FULL_ENDPOINT,
      platform: "gcfv2",
      callableTrigger: {},
    });
  });

  it("should merge options and globalOptions", () => {
    options.setGlobalOptions({
      concurrency: 20,
      region: "europe-west1",
      minInstances: 1,
    });

    const result = https.onCall(
      {
        region: ["us-west1", "us-central1"],
        minInstances: 3,
      },
      () => 42
    );

    expect(result.__trigger).to.deep.equal({
      platform: "gcfv2",
      httpsTrigger: {
        allowInsecure: false,
      },
      concurrency: 20,
      minInstances: 3,
      regions: ["us-west1", "us-central1"],
      labels: {
        "deployment-callable": "true",
      },
    });

    expect(result.__endpoint).to.deep.equal({
      ...MINIMAL_V2_ENDPOINT,
      platform: "gcfv2",
      callableTrigger: {},
      concurrency: 20,
      minInstances: 3,
      region: ["us-west1", "us-central1"],
      labels: {},
    });
  });

  it("has a .run method", async () => {
    const cf = https.onCall((request) => {
      return request;
    });

    const request: any = {
      data: "data",
      instanceIdToken: "token",
      auth: {
        uid: "abc",
        token: "token",
      },
    };
    await expect(cf.run(request)).to.eventually.deep.equal(request);
  });

  it("should be an express handler", async () => {
    const func = https.onCall(() => 42);

    const req = request({ headers: { origin: "example.com" } });

    const resp = await runHandler(func, req);
    expect(resp.body).to.deep.equal(JSON.stringify({ result: 42 }));
  });

  it("should enforce CORS options", async () => {
    const func = https.onCall({ cors: "example.com" }, () => {
      throw new Error("Should not reach here for OPTIONS preflight");
    });

    const req = request({
      headers: {
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "origin",
        origin: "example.com",
      },
      method: "OPTIONS",
    });

    const resp = await runHandler(func, req);
    expect(resp.status).to.equal(204);
    expect(resp.body).to.be.undefined;
    expect(resp.headers).to.deep.equal({
      "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Origin": "example.com",
      "Content-Length": "0",
      Vary: "Origin, Access-Control-Request-Headers",
    });
  });

  it("should allow cors params", async () => {
    const func = https.onCall({ cors: origins }, () => 42);
    const req = request({
      headers: {
        referrer: "example.com",
        "content-type": "application/json",
        origin: "example.com",
      },
      method: "OPTIONS",
    });

    const response = await runHandler(func, req);

    expect(response.status).to.equal(204);
    expect(response.headers).to.deep.equal({
      "Access-Control-Allow-Origin": "example.com",
      "Access-Control-Allow-Methods": "POST",
      "Content-Length": "0",
      Vary: "Origin, Access-Control-Request-Headers",
    });
  });

  it("should allow boolean params for enforceAppCheck", async () => {
    const enforceAppCheck = defineBoolean("ENFORCE_APP_CHECK");
    try {
      process.env.ENFORCE_APP_CHECK = "true";
      const func = https.onCall({ enforceAppCheck }, () => 42);

      const req = request({ headers: { origin: "example.com" } }); // No app check token
      const resp = await runHandler(func, req);
      expect(resp.status).to.equal(401);
    } finally {
      delete process.env.ENFORCE_APP_CHECK;
      clearParams();
    }
  });

  it("should allow boolean params for consumeAppCheckToken", async () => {
    const consumeAppCheckToken = defineBoolean("CONSUME_APP_CHECK_TOKEN");
    sinon.stub(debug, "isDebugFeatureEnabled").withArgs("skipTokenVerification").returns(true);
    try {
      process.env.CONSUME_APP_CHECK_TOKEN = "true";
      const func = https.onCall({ consumeAppCheckToken }, (request) => {
        return { alreadyConsumed: request.app?.alreadyConsumed };
      });

      const req = request({ headers: { "X-Firebase-AppCheck": "valid_token_ignored_on_skip" } });
      const resp = await runHandler(func, req);

      expect(resp.status).to.equal(200);
      const result = JSON.parse(resp.body).result;
      expect(result.alreadyConsumed).to.satisfy((v) => v === false || v === null);
    } finally {
      delete process.env.CONSUME_APP_CHECK_TOKEN;
      clearParams();
      sinon.restore();
    }
  });

  it("overrides CORS headers if debug feature is enabled", async () => {
    sinon.stub(debug, "isDebugFeatureEnabled").withArgs("enableCors").returns(true);

    const func = https.onCall({ cors: "example.com" }, () => {
      throw new Error("Should not reach here for OPTIONS preflight");
    });
    const req = request({
      headers: {
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "origin",
        origin: "localhost",
      },
      method: "OPTIONS",
    });

    const response = await runHandler(func, req);

    expect(response.status).to.equal(204);
    expect(response.body).to.be.undefined;
    expect(response.headers).to.deep.equal({
      "Access-Control-Allow-Methods": "POST",
      "Access-Control-Allow-Origin": "localhost",
      "Content-Length": "0",
      Vary: "Origin, Access-Control-Request-Headers",
    });

    sinon.restore();
  });

  it("adds CORS headers", async () => {
    const func = https.onCall(() => 42);
    const req = request({ headers: { origin: "example.com" } });
    const response = await runHandler(func, req);

    expect(response.status).to.equal(200);
    expect(response.body).to.be.deep.equal(JSON.stringify({ result: 42 }));
    expect(response.headers).to.deep.equal(expectedResponseHeaders);
  });

  // These tests pass if the code transpiles
  it("allows desirable syntax", () => {
    https.onCall<string, string>(
      (request: https.CallableRequest<string>) => `hello, ${request.data}!`
    );
    https.onCall<string>((request: https.CallableRequest<string>) => `hello, ${request.data}!`);
    https.onCall<string>((request: https.CallableRequest) => `hello, ${request.data}!`);
    https.onCall((request: https.CallableRequest<string>) => `Hello, ${request.data}`);
    https.onCall((request: https.CallableRequest) => `Hello, ${request.data}`);
  });

  it("calls init function", async () => {
    const func = https.onCall(() => 42);

    const req = request({ headers: { origin: "example.com" } });
    let hello;
    onInit(() => (hello = "world"));
    expect(hello).to.be.undefined;
    await runHandler(func, req);
    expect(hello).to.equal("world");
  });

  it("should not warn when using Expression-based cors config during deployment", async () => {
    await testWarningForCorsExpression(
      (opts) => https.onCall(opts, () => 42),
      "http://localhost:5173"
    );
  });

  it("should not crash when a string or list parameter is passed in", () => {
    const stringParam = defineString("ALLOWED_ORIGIN");
    const listParam = defineList("ALLOWED_ORIGINS");

    const funcString = https.onCall({ cors: stringParam }, () => 42);
    const funcList = https.onCall({ cors: listParam }, () => 42);

    expect(funcString).to.be.a("function");
    expect(funcList).to.be.a("function");
  });

  it("rejects timeoutSeconds above the 3600s HTTPS limit", () => {
    expect(() => https.onCall({ timeoutSeconds: 3601 }, () => 42)).to.throw(
      /between 0 and 3600 for HTTPS and callable functions/
    );
  });

  describe("authPolicy", () => {
    before(() => {
      sinon.stub(debug, "isDebugFeatureEnabled").withArgs("skipTokenVerification").returns(true);
    });

    after(() => {
      sinon.restore();
    });

    it("should check isSignedIn", async () => {
      const func = https.onCall(
        {
          authPolicy: https.isSignedIn(),
        },
        () => 42
      );

      const authResp = await runHandler(func, request({ auth: { sub: "inlined" } }));
      expect(authResp.status).to.equal(200);

      const anonResp = await runHandler(func, request({}));
      expect(anonResp.status).to.equal(403);
    });

    it("should check hasClaim", async () => {
      const anyValue = https.onCall(
        {
          authPolicy: https.hasClaim("meaning"),
        },
        () => "HHGTTG"
      );
      const specificValue = https.onCall(
        {
          authPolicy: https.hasClaim("meaning", "42"),
        },
        () => "HHGTG"
      );

      const cases: Array<{ fn: Handler; auth?: Record<string, string>; status: number }> = [
        { fn: anyValue, auth: { meaning: "42" }, status: 200 },
        { fn: anyValue, auth: { meaning: "43" }, status: 200 },
        { fn: anyValue, auth: { order: "66" }, status: 403 },
        { fn: anyValue, status: 403 },
        { fn: specificValue, auth: { meaning: "42" }, status: 200 },
        { fn: specificValue, auth: { meaning: "43" }, status: 403 },
        { fn: specificValue, auth: { order: "66" }, status: 403 },
        { fn: specificValue, status: 403 },
      ];
      for (const test of cases) {
        const resp = await runHandler(test.fn as any, request({ auth: test.auth }));
        expect(resp.status).to.equal(test.status);
      }
    });

    it("can be any callback", async () => {
      const divTwo = https.onCall<number>(
        {
          authPolicy: (auth, data) => data % 2 === 0,
        },
        (req) => req.data / 2
      );

      const authorized = await runHandler(divTwo, request({ data: 2 }));
      expect(authorized.status).to.equal(200);
      const accessDenied = await runHandler(divTwo, request({ data: 1 }));
      expect(accessDenied.status).to.equal(403);
    });
  });

  describe("v1-compatible getters", () => {
    beforeEach(() => {
      sinon.stub(debug, "isDebugFeatureEnabled").withArgs("skipTokenVerification").returns(true);
    });

    afterEach(() => {
      sinon.restore();
    });

    it("should provide a v1-compatible context getter on the request object", async () => {
      let capturedRequest: any;
      const func = https.onCall((req) => {
        capturedRequest = req;
        return { ok: true };
      });

      const appCheckPayload = Buffer.from(JSON.stringify({ sub: "app-id-123" }), "utf-8").toString(
        "base64"
      );
      const mockReq = request({
        data: { message: "hello-callable" },
        auth: { sub: "user-uid-456", email: "user@example.com" },
        headers: {
          "content-type": "application/json",
          "x-firebase-appcheck": `header.${appCheckPayload}.sig`,
          "firebase-instance-id-token": "iid-token-789",
        },
      });

      const resp = await runHandler(func, mockReq);
      expect(resp.status).to.equal(200);
      expect(Object.keys(capturedRequest)).to.not.include("context");
      expect(capturedRequest.context).to.equal(capturedRequest.context);
      expect(capturedRequest.context).to.deep.equal({
        rawRequest: mockReq,
        auth: capturedRequest.auth,
        app: capturedRequest.app,
        instanceIdToken: "iid-token-789",
      });
      expect(capturedRequest.context.auth.uid).to.equal("user-uid-456");
      expect(capturedRequest.context.app.appId).to.equal("app-id-123");
    });

    it("should support v1 destructuring assignment ({ data, context }) with and without options", async () => {
      const funcNoOpts = https.onCall<{ greeting: string }>(({ data, context }) => {
        return {
          greeting: data.greeting,
          uid: context.auth?.uid,
          iid: context.instanceIdToken,
        };
      });

      const funcWithOpts = https.onCall<{ target: string }>({ cors: true }, ({ data, context }) => {
        return {
          target: data.target,
          uid: context.auth?.uid,
          hasRawRequest: Boolean(context.rawRequest),
        };
      });

      const req1 = request({
        data: { greeting: "hi-no-opts" },
        auth: { sub: "uid-no-opts" },
        headers: {
          "content-type": "application/json",
          "firebase-instance-id-token": "iid-no-opts",
        },
      });
      const resp1 = await runHandler(funcNoOpts, req1);
      expect(resp1.status).to.equal(200);
      expect(JSON.parse(resp1.body)).to.deep.equal({
        result: {
          greeting: "hi-no-opts",
          uid: "uid-no-opts",
          iid: "iid-no-opts",
        },
      });

      const req2 = request({
        data: { target: "world-with-opts" },
        auth: { sub: "uid-with-opts" },
        headers: {
          "content-type": "application/json",
        },
      });
      const resp2 = await runHandler(funcWithOpts, req2);
      expect(resp2.status).to.equal(200);
      expect(JSON.parse(resp2.body)).to.deep.equal({
        result: {
          target: "world-with-opts",
          uid: "uid-with-opts",
          hasRawRequest: true,
        },
      });
    });

    it("should provide v1-compatible context through .run() and preserve existing context", async () => {
      const fn = https.onCall<{ payload: string }>(({ data, context }) => {
        return {
          payload: data.payload,
          uid: context.auth?.uid,
          appId: context.app?.appId,
          iid: context.instanceIdToken,
          rawRequest: context.rawRequest,
        };
      });

      const fakeRawRequest = { headers: { "x-test": "raw-req-1" } } as any;
      const result = await fn.run({
        data: { payload: "run-data" },
        auth: { uid: "run-uid", token: {} as any, rawToken: "run-raw-token" },
        app: { appId: "run-app-id", token: {} as any },
        instanceIdToken: "run-iid",
        rawRequest: fakeRawRequest,
        acceptsStreaming: false,
      });

      expect(result).to.deep.equal({
        payload: "run-data",
        uid: "run-uid",
        appId: "run-app-id",
        iid: "run-iid",
        rawRequest: fakeRawRequest,
      });

      const frozenResult = await fn.run(
        Object.freeze({
          data: { payload: "frozen-data" },
          auth: { uid: "frozen-uid", token: {} as any, rawToken: "frozen-token" },
          rawRequest: fakeRawRequest,
          acceptsStreaming: false,
        })
      );
      expect(frozenResult.payload).to.equal("frozen-data");
      expect(frozenResult.uid).to.equal("frozen-uid");

      const customContext = { auth: { uid: "custom-ctx-uid" }, rawRequest: fakeRawRequest } as any;
      const presetResult = await fn.run({
        data: { payload: "preset-data" },
        rawRequest: fakeRawRequest,
        acceptsStreaming: false,
        context: customContext,
      } as any);
      expect(presetResult.uid).to.equal("custom-ctx-uid");
    });

    it("should memoize context, keep it non-enumerable, and refresh on reused fixtures in .run()", async () => {
      let receivedReq: any;
      let firstRead: any;
      let secondRead: any;
      const fn = https.onCall<{ payload: string }>((req) => {
        receivedReq = req;
        firstRead = req.context;
        secondRead = req.context;
        return {
          payload: req.data.payload,
          uid: req.context.auth?.uid,
          appId: req.context.app?.appId,
          iid: req.context.instanceIdToken,
          rawRequest: req.context.rawRequest,
        };
      });

      const rawReq1 = { headers: { "x-test": "raw-1" } } as any;
      const rawReq2 = { headers: { "x-test": "raw-2" } } as any;
      const fixture: https.CallableRequest<{ payload: string }> = {
        data: { payload: "call-1" },
        auth: { uid: "uid-1", token: {} as any, rawToken: "tok-1" },
        app: { appId: "app-1", token: {} as any },
        instanceIdToken: "iid-1",
        rawRequest: rawReq1,
        acceptsStreaming: false,
      };

      const res1 = await fn.run(fixture);
      expect(receivedReq).to.equal(fixture);
      expect(firstRead).to.equal(secondRead);
      expect(Object.keys(fixture)).to.not.include("context");
      expect(res1).to.deep.equal({
        payload: "call-1",
        uid: "uid-1",
        appId: "app-1",
        iid: "iid-1",
        rawRequest: rawReq1,
      });

      fixture.data = { payload: "call-2" };
      fixture.auth = { uid: "uid-2", token: {} as any, rawToken: "tok-2" };
      fixture.app = { appId: "app-2", token: {} as any };
      fixture.instanceIdToken = "iid-2";
      fixture.rawRequest = rawReq2;

      const res2 = await fn.run(fixture);
      expect(receivedReq).to.equal(fixture);
      expect(firstRead).to.equal(secondRead);
      expect(res2).to.deep.equal({
        payload: "call-2",
        uid: "uid-2",
        appId: "app-2",
        iid: "iid-2",
        rawRequest: rawReq2,
      });

      delete fixture.auth;
      const res3 = await fn.run(fixture);
      expect(res3.uid).to.be.undefined;

      Object.freeze(fixture);
      const res4 = await fn.run(fixture);
      expect(res4.appId).to.equal("app-2");
      expect(res4.iid).to.equal("iid-2");
    });

    it("should handle null/undefined and preserve non-enumerable preset context in .run()", async () => {
      const passthrough = https.onCall((req: any) => req);
      expect(await passthrough.run(null as any)).to.be.null;
      expect(await passthrough.run(undefined as any)).to.be.undefined;

      let getterInvoked = 0;
      const fakeRawRequest = { headers: { "x-test": "frozen-non-enum" } } as any;
      const customContext = { auth: { uid: "non-enum-uid" }, rawRequest: fakeRawRequest };
      const frozenWithNonEnumContext = Object.freeze(
        Object.defineProperty(
          {
            data: { payload: "frozen-non-enum-data" },
            rawRequest: fakeRawRequest,
            acceptsStreaming: false,
          },
          "context",
          {
            get: () => {
              getterInvoked++;
              return customContext;
            },
            enumerable: false,
            configurable: false,
          }
        )
      );

      const fnNoRead = https.onCall<{ payload: string }>((req) => req.data.payload);
      expect(await fnNoRead.run(frozenWithNonEnumContext)).to.equal("frozen-non-enum-data");
      expect(getterInvoked).to.equal(0);

      const fnRead = https.onCall<{ payload: string }>(({ data, context }) => ({
        payload: data.payload,
        uid: context.auth?.uid,
      }));
      expect(await fnRead.run(frozenWithNonEnumContext)).to.deep.equal({
        payload: "frozen-non-enum-data",
        uid: "non-enum-uid",
      });
      expect(getterInvoked).to.equal(1);
    });
  });
});

describe("onCallGenkit", () => {
  it("calls with JSON requests", async () => {
    const flow = {
      __action: {
        name: "test",
      },
      run: sinon.stub(),
      stream: sinon.stub(),
    };
    flow.run.withArgs("answer").returns({ result: 42 });
    flow.stream.throws("Unexpected stream");

    const f = https.onCallGenkit(flow);

    const req = request({ data: "answer" });
    const res = await runHandler(f, req);
    expect(JSON.parse(res.body)).to.deep.equal({ result: 42 });
  });

  it("Streams with SSE requests", async () => {
    const flow = {
      __action: {
        name: "test",
      },
      run: sinon.stub(),
      stream: sinon.stub(),
    };
    flow.run.onFirstCall().throws();
    flow.stream.withArgs("answer").returns({
      stream: (async function* () {
        await Promise.resolve();
        yield 1;
        await Promise.resolve();
        yield 2;
      })(),
      output: Promise.resolve(42),
    });

    const f = https.onCallGenkit(flow);

    const req = request({ data: "answer", headers: { accept: "text/event-stream" } });
    const res = await runHandler(f, req);
    expect(res.body).to.equal(
      ['data: {"message":1}', 'data: {"message":2}', 'data: {"result":42}', ""].join("\n\n")
    );
  });

  it("Exports types that are compatible with the genkit library (compilation is success)", () => {
    const ai = genkit({});
    const flow = ai.defineFlow("test", () => 42);
    https.onCallGenkit(flow);
  });
});

describe("Response", () => {
  it("re-exports the express Response type along with its type parameters", () => {
    expectType<ExpressResponse<{ ok: boolean }>>({} as https.Response<{ ok: boolean }>);
    expectType<https.Response<{ ok: boolean }>>({} as ExpressResponse<{ ok: boolean }>);
  });
});
