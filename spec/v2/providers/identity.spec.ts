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
import { App, deleteApp, initializeApp } from "firebase-admin/app";
import { setApp } from "../../../src/common/app";
import * as debug from "../../../src/common/debug";
import * as identity from "../../../src/v2/providers/identity";
import { MINIMAL_V2_ENDPOINT } from "../../fixtures";
import { onInit } from "../../../src/v2/core";
import { MockRequest } from "../../fixtures/mockrequest";
import { runHandler } from "../../helper";
import { defineString, clearParams } from "../../../src/params";
import * as logger from "../../../src/logger";

const IDENTITY_TOOLKIT_API = "identitytoolkit.googleapis.com";
const REGION = "us-west1";

const BEFORE_CREATE_TRIGGER = {
  eventType: "providers/cloud.auth/eventTypes/user.beforeCreate",
  options: {
    accessToken: false,
    idToken: false,
    refreshToken: false,
  },
};

const BEFORE_SIGN_IN_TRIGGER = {
  eventType: "providers/cloud.auth/eventTypes/user.beforeSignIn",
  options: {
    accessToken: false,
    idToken: false,
    refreshToken: false,
  },
};

const BEFORE_EMAIL_TRIGGER = {
  eventType: "providers/cloud.auth/eventTypes/user.beforeSendEmail",
  options: {},
};

const BEFORE_SMS_TRIGGER = {
  eventType: "providers/cloud.auth/eventTypes/user.beforeSendSms",
  options: {},
};

const opts: identity.BlockingOptions = {
  accessToken: true,
  refreshToken: false,
  minInstances: 1,
  region: REGION,
};

describe("identity", () => {
  describe("beforeUserCreated", () => {
    it("should accept a handler", () => {
      const fn = identity.beforeUserCreated(() => Promise.resolve());

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        blockingTrigger: BEFORE_CREATE_TRIGGER,
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("should accept options and a handler", () => {
      const fn = identity.beforeUserCreated(opts, () => Promise.resolve());

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        minInstances: 1,
        region: [REGION],
        blockingTrigger: {
          ...BEFORE_CREATE_TRIGGER,
          options: {
            ...BEFORE_CREATE_TRIGGER.options,
            accessToken: true,
          },
        },
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("calls init function", async () => {
      const func = identity.beforeUserCreated(() => null);

      const req = new MockRequest(
        {
          data: {},
        },
        {
          "content-type": "application/json",
          origin: "example.com",
        }
      );
      req.method = "POST";

      let hello;
      onInit(() => (hello = "world"));
      expect(hello).to.be.undefined;
      await runHandler(func, req as any);
      expect(hello).to.equal("world");
    });

    it("should reject bad method and log it as a warning, not an error", async () => {
      const errorSpy = sinon.spy(logger, "error");
      const warnSpy = sinon.spy(logger, "warn");
      try {
        const func = identity.beforeUserCreated(() => null);
        const req = new MockRequest({ data: {} }, { "content-type": "application/json" });
        req.method = "GET";

        const res = await runHandler(func, req as any);

        expect(res.status).to.equal(400);
        expect(errorSpy.called).to.be.false;
        expect(warnSpy.calledWith('Request has invalid method "GET".')).to.be.true;
      } finally {
        errorSpy.restore();
        warnSpy.restore();
      }
    });
  });

  describe("beforeUserSignedIn", () => {
    it("should accept a handler", () => {
      const fn = identity.beforeUserSignedIn(() => Promise.resolve());

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        blockingTrigger: BEFORE_SIGN_IN_TRIGGER,
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("should accept options and a handler", () => {
      const fn = identity.beforeUserSignedIn(opts, () => Promise.resolve());

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        minInstances: 1,
        region: [REGION],
        blockingTrigger: {
          ...BEFORE_SIGN_IN_TRIGGER,
          options: {
            ...BEFORE_SIGN_IN_TRIGGER.options,
            accessToken: true,
          },
        },
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("calls init function", async () => {
      const func = identity.beforeUserSignedIn(() => null);

      const req = new MockRequest(
        {
          data: {},
        },
        {
          "content-type": "application/json",
          origin: "example.com",
        }
      );
      req.method = "POST";

      let hello;
      onInit(() => (hello = "world"));
      expect(hello).to.be.undefined;
      await runHandler(func, req as any);
      expect(hello).to.equal("world");
    });
  });

  describe("beforeEmailSent", () => {
    it("should accept a handler", () => {
      const fn = identity.beforeEmailSent(() => Promise.resolve());

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        blockingTrigger: BEFORE_EMAIL_TRIGGER,
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("should accept options and a handler", () => {
      const fn = identity.beforeEmailSent(
        { region: opts.region, minInstances: opts.minInstances },
        () => Promise.resolve()
      );

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        minInstances: 1,
        region: [REGION],
        blockingTrigger: {
          ...BEFORE_EMAIL_TRIGGER,
        },
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });
  });

  describe("beforeSmsSent", () => {
    it("should accept a handler", () => {
      const fn = identity.beforeSmsSent(() => Promise.resolve());

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        blockingTrigger: BEFORE_SMS_TRIGGER,
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("should accept options and a handler", () => {
      const fn = identity.beforeSmsSent(
        { region: opts.region, minInstances: opts.minInstances },
        () => Promise.resolve()
      );

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        minInstances: 1,
        region: [REGION],
        blockingTrigger: {
          ...BEFORE_SMS_TRIGGER,
        },
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });
  });

  describe("blocking functions v1-compatible getters", () => {
    let app: App;

    function makeBlockingRequest(payload: Record<string, unknown>): MockRequest {
      const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
      const req = new MockRequest(
        {
          data: {
            jwt: `header.${encoded}.signature`,
          },
        },
        {
          "content-type": "application/json",
        }
      );
      req.method = "POST";
      return req;
    }

    before(() => {
      app = initializeApp({ projectId: "blocking-compat-project" }, "identity-blocking-compat");
      setApp(app);
    });

    after(async () => {
      setApp(undefined);
      await deleteApp(app);
    });

    beforeEach(() => {
      process.env.GCLOUD_PROJECT = "blocking-compat-project";
      sinon.stub(debug, "isDebugFeatureEnabled").withArgs("skipTokenVerification").returns(true);
    });

    afterEach(() => {
      delete process.env.GCLOUD_PROJECT;
      sinon.restore();
    });

    it("should provide v1-compatible user and context getters for beforeUserCreated", async () => {
      let capturedEvent: any;
      let destructuredUser: any;
      let destructuredContext: any;

      const fn = identity.beforeUserCreated((event) => {
        capturedEvent = event;
        const { user, context } = event;
        destructuredUser = user;
        destructuredContext = context;
        return { displayName: `Created:${user.displayName}` };
      });

      const req = makeBlockingRequest({
        aud: "https://us-central1-blocking-compat-project.cloudfunctions.net/fn",
        exp: 3600,
        iat: 1700000000,
        iss: "https://securetoken.google.com/blocking-compat-project",
        sub: "create-uid-1",
        event_id: "create-event-id-1",
        event_type: "beforeCreate",
        ip_address: "203.0.113.10",
        user_agent: "TestAgent-Create/1.0",
        locale: "en-US",
        sign_in_method: "password",
        user_record: {
          uid: "create-uid-1",
          email: "create@example.com",
          email_verified: false,
          display_name: "Alice",
          provider_data: [],
        },
      });

      const res = await runHandler(fn, req as any);
      expect(res.status).to.equal(200);
      expect(JSON.parse(res.body)).to.deep.equal({
        userRecord: {
          displayName: "Created:Alice",
          updateMask: "displayName",
        },
      });
      expect(Object.keys(capturedEvent)).to.not.include("user");
      expect(Object.keys(capturedEvent)).to.not.include("context");
      expect(capturedEvent.user).to.equal(capturedEvent.data);
      expect(capturedEvent.context).to.equal(capturedEvent.context);
      expect("data" in destructuredContext).to.be.false;
      expect(destructuredUser.uid).to.equal("create-uid-1");
      expect(destructuredUser.email).to.equal("create@example.com");
      expect(destructuredContext.eventId).to.equal("create-event-id-1");
      expect(destructuredContext.ipAddress).to.equal("203.0.113.10");
      expect(destructuredContext.userAgent).to.equal("TestAgent-Create/1.0");
      expect(destructuredContext.locale).to.equal("en-US");
      expect(destructuredContext.eventType).to.equal(
        "providers/cloud.auth/eventTypes/user.beforeCreate:password"
      );
      expect(destructuredContext.resource).to.deep.equal({
        service: "identitytoolkit.googleapis.com",
        name: "projects/blocking-compat-project",
      });
    });

    it("should support destructuring ({ user, context }) for beforeUserSignedIn with options", async () => {
      const fn = identity.beforeUserSignedIn(opts, ({ user, context }) => {
        return {
          sessionClaims: {
            uid: user.uid,
            ip: context.ipAddress,
            eventId: context.eventId,
          },
        };
      });

      const req = makeBlockingRequest({
        aud: "https://us-west1-blocking-compat-project.cloudfunctions.net/fn",
        exp: 3600,
        iat: 1700000100,
        iss: "https://securetoken.google.com/blocking-compat-project",
        sub: "signin-uid-2",
        event_id: "signin-event-id-2",
        event_type: "beforeSignIn",
        ip_address: "203.0.113.20",
        user_agent: "TestAgent-SignIn/2.0",
        sign_in_method: "google.com",
        user_record: {
          uid: "signin-uid-2",
          email: "signin@example.com",
          email_verified: true,
          provider_data: [],
        },
      });

      const res = await runHandler(fn, req as any);
      expect(res.status).to.equal(200);
      expect(JSON.parse(res.body)).to.deep.equal({
        userRecord: {
          sessionClaims: {
            uid: "signin-uid-2",
            ip: "203.0.113.20",
            eventId: "signin-event-id-2",
          },
          updateMask: "sessionClaims",
        },
      });
    });

    it("should support destructuring ({ context }) for beforeEmailSent without defining user", async () => {
      let capturedEvent: any;
      let capturedContext: any;
      const fn = identity.beforeEmailSent(({ context }) => {
        capturedContext = context;
        return { recaptchaActionOverride: "ALLOW" };
      });
      const fnWithOpts = identity.beforeEmailSent({ region: REGION }, (event) => {
        capturedEvent = event;
        return { recaptchaActionOverride: "BLOCK" };
      });

      const req = makeBlockingRequest({
        aud: "https://us-west1-blocking-compat-project.cloudfunctions.net/fn",
        exp: 3600,
        iat: 1700000200,
        iss: "https://securetoken.google.com/blocking-compat-project",
        event_id: "email-event-id-3",
        event_type: "beforeSendEmail",
        ip_address: "203.0.113.30",
        user_agent: "TestAgent-Email/3.0",
        email_type: "PASSWORD_RESET",
        email: "reset@example.com",
      });

      const res1 = await runHandler(fn, req as any);
      expect(res1.status).to.equal(200);
      expect(JSON.parse(res1.body)).to.deep.equal({ recaptchaActionOverride: "ALLOW" });
      expect(capturedContext.eventId).to.equal("email-event-id-3");
      expect(capturedContext.emailType).to.equal("PASSWORD_RESET");
      expect(capturedContext.additionalUserInfo.email).to.equal("reset@example.com");
      expect("data" in capturedContext).to.be.false;

      const res2 = await runHandler(fnWithOpts, req as any);
      expect(res2.status).to.equal(200);
      expect(JSON.parse(res2.body)).to.deep.equal({ recaptchaActionOverride: "BLOCK" });
      expect("user" in capturedEvent).to.be.false;
      expect(capturedEvent.context.eventId).to.equal("email-event-id-3");
    });

    it("should support destructuring ({ context }) for beforeSmsSent without defining user", async () => {
      let capturedEvent: any;
      const fn = identity.beforeSmsSent({ region: REGION }, (event) => {
        capturedEvent = event;
        const { context } = event;
        expect(context.smsType).to.equal("SIGN_IN_OR_SIGN_UP");
        expect(context.additionalUserInfo?.phoneNumber).to.equal("+15550100000");
        return { recaptchaActionOverride: "ALLOW" };
      });

      const req = makeBlockingRequest({
        aud: "https://us-west1-blocking-compat-project.cloudfunctions.net/fn",
        exp: 3600,
        iat: 1700000300,
        iss: "https://securetoken.google.com/blocking-compat-project",
        event_id: "sms-event-id-4",
        event_type: "beforeSendSms",
        ip_address: "203.0.113.40",
        user_agent: "TestAgent-Sms/4.0",
        sms_type: "SIGN_IN_OR_SIGN_UP",
        phone_number: "+15550100000",
      });

      const res = await runHandler(fn, req as any);
      expect(res.status).to.equal(200);
      expect(JSON.parse(res.body)).to.deep.equal({ recaptchaActionOverride: "ALLOW" });
      expect("user" in capturedEvent).to.be.false;
      expect(capturedEvent.context.ipAddress).to.equal("203.0.113.40");
    });

    it("should support v1-compatible getters through .run()", async () => {
      const createFn: any = identity.beforeUserCreated(({ user, context }) => ({
        displayName: `${user.uid}:${context.ipAddress}`,
      }));
      const createRes = await createFn.run(
        Object.freeze({
          eventId: "run-create-event",
          eventType: "providers/cloud.auth/eventTypes/user.beforeCreate",
          ipAddress: "198.51.100.1",
          userAgent: "RunAgent/1.0",
          timestamp: "2026-01-01T00:00:00Z",
          resource: { service: "identitytoolkit.googleapis.com", name: "projects/p" },
          params: {},
          data: {
            uid: "run-uid-1",
            emailVerified: true,
            disabled: false,
            metadata: { creationTime: "", lastSignInTime: "" },
            providerData: [],
          },
        })
      );
      expect(createRes).to.deep.equal({ displayName: "run-uid-1:198.51.100.1" });

      const emailFn: any = identity.beforeEmailSent((event) => {
        expect("user" in event).to.be.false;
        expect("data" in event.context).to.be.false;
        return {
          recaptchaActionOverride: event.context.ipAddress === "198.51.100.2" ? "ALLOW" : "BLOCK",
        };
      });
      const emailRes = await emailFn.run({
        eventId: "run-email-event",
        eventType: "providers/cloud.auth/eventTypes/user.beforeSendEmail",
        ipAddress: "198.51.100.2",
        userAgent: "RunAgent/2.0",
        timestamp: "2026-01-01T00:00:00Z",
        resource: { service: "identitytoolkit.googleapis.com", name: "projects/p" },
        params: {},
      });
      expect(emailRes).to.deep.equal({ recaptchaActionOverride: "ALLOW" });
    });

    it("should handle beforeUserSignedIn.run(), beforeSmsSent.run(), and null/undefined inputs", async () => {
      const signInFn: any = identity.beforeUserSignedIn(({ user, context }) => ({
        sessionClaims: { uid: user.uid, ip: context.ipAddress },
      }));
      const signInRes = await signInFn.run({
        eventId: "run-signin-event",
        eventType: "providers/cloud.auth/eventTypes/user.beforeSignIn",
        ipAddress: "198.51.100.3",
        userAgent: "SignInAgent/1.0",
        timestamp: "2026-01-01T00:00:00Z",
        resource: { service: "identitytoolkit.googleapis.com", name: "projects/p" },
        params: {},
        data: {
          uid: "run-signin-uid",
          emailVerified: false,
          disabled: false,
          metadata: { creationTime: "", lastSignInTime: "" },
          providerData: [],
        },
      });
      expect(signInRes).to.deep.equal({
        sessionClaims: { uid: "run-signin-uid", ip: "198.51.100.3" },
      });

      const smsFn: any = identity.beforeSmsSent((event) => {
        expect("user" in event).to.be.false;
        expect("data" in event.context).to.be.false;
        return {
          recaptchaActionOverride: event.context.ipAddress === "198.51.100.4" ? "ALLOW" : "BLOCK",
        };
      });
      const smsRes = await smsFn.run({
        eventId: "run-sms-event",
        eventType: "providers/cloud.auth/eventTypes/user.beforeSendSms",
        ipAddress: "198.51.100.4",
        userAgent: "SmsAgent/1.0",
        timestamp: "2026-01-01T00:00:00Z",
        resource: { service: "identitytoolkit.googleapis.com", name: "projects/p" },
        params: {},
      });
      expect(smsRes).to.deep.equal({ recaptchaActionOverride: "ALLOW" });

      const passthrough: any = identity.beforeUserCreated((ev: any) => ev);
      expect(await passthrough.run(null)).to.be.null;
      expect(await passthrough.run(undefined)).to.be.undefined;
    });

    it("should preserve preset user/context without leaking user into context in .run()", async () => {
      const presetUser = {
        uid: "preset-user-uid",
        emailVerified: true,
        disabled: false,
        metadata: { creationTime: "", lastSignInTime: "" },
        providerData: [],
      };
      let capturedContext: any;
      const createFn: any = identity.beforeUserCreated(({ user, context }) => {
        capturedContext = context;
        return { displayName: `${user.uid}:${context.ipAddress}` };
      });
      const resWithPresetUser = await createFn.run({
        eventId: "preset-user-event",
        eventType: "providers/cloud.auth/eventTypes/user.beforeCreate",
        ipAddress: "198.51.100.5",
        userAgent: "PresetUserAgent/1.0",
        timestamp: "2026-01-01T00:00:00Z",
        resource: { service: "identitytoolkit.googleapis.com", name: "projects/p" },
        params: {},
        user: presetUser,
      });
      expect(resWithPresetUser).to.deep.equal({ displayName: "preset-user-uid:198.51.100.5" });
      expect("user" in capturedContext).to.be.false;
      expect("data" in capturedContext).to.be.false;
      expect("context" in capturedContext).to.be.false;

      let ctxGetterCalls = 0;
      const customNonEnumContext = { ipAddress: "198.51.100.6", locale: "de" };
      const frozenWithNonEnumContext = Object.freeze(
        Object.defineProperty(
          {
            eventId: "frozen-non-enum-event",
            eventType: "providers/cloud.auth/eventTypes/user.beforeCreate",
            ipAddress: "198.51.100.99",
            userAgent: "FrozenAgent/1.0",
            timestamp: "2026-01-01T00:00:00Z",
            resource: { service: "identitytoolkit.googleapis.com", name: "projects/p" },
            params: {},
            data: {
              uid: "frozen-data-uid",
              emailVerified: false,
              disabled: false,
              metadata: { creationTime: "", lastSignInTime: "" },
              providerData: [],
            },
          },
          "context",
          {
            get: () => {
              ctxGetterCalls++;
              return customNonEnumContext;
            },
            enumerable: false,
            configurable: false,
          }
        )
      );
      const frozenRes = await createFn.run(frozenWithNonEnumContext);
      expect(frozenRes).to.deep.equal({ displayName: "frozen-data-uid:198.51.100.6" });
      expect(ctxGetterCalls).to.equal(1);
    });

    it("should memoize context, keep getters non-enumerable, and refresh on reused fixtures in .run()", async () => {
      let receivedEvent: any;
      let ctxRead1: any;
      let ctxRead2: any;
      const createFn: any = identity.beforeUserCreated((ev) => {
        receivedEvent = ev;
        ctxRead1 = ev.context;
        ctxRead2 = ev.context;
        return {
          displayName: `${ev.user.uid}:${ev.context.ipAddress}:${ev.context.locale}`,
        };
      });

      const fixture: any = {
        eventId: "reused-event-1",
        eventType: "providers/cloud.auth/eventTypes/user.beforeCreate",
        ipAddress: "198.51.100.10",
        locale: "en-US",
        userAgent: "ReuseAgent/1.0",
        timestamp: "2026-01-01T00:00:00Z",
        resource: { service: "identitytoolkit.googleapis.com", name: "projects/p" },
        params: {},
        data: {
          uid: "reused-uid-1",
          emailVerified: true,
          disabled: false,
          metadata: { creationTime: "", lastSignInTime: "" },
          providerData: [],
        },
      };

      const res1 = await createFn.run(fixture);
      expect(receivedEvent).to.equal(fixture);
      expect(ctxRead1).to.equal(ctxRead2);
      expect(Object.keys(fixture)).to.not.include("context");
      expect(Object.keys(fixture)).to.not.include("user");
      expect(res1).to.deep.equal({ displayName: "reused-uid-1:198.51.100.10:en-US" });

      fixture.ipAddress = "198.51.100.20";
      fixture.locale = "fr-FR";
      fixture.data = { ...fixture.data, uid: "reused-uid-2" };
      const res2 = await createFn.run(fixture);
      expect(receivedEvent).to.equal(fixture);
      expect(ctxRead1).to.equal(ctxRead2);
      expect(res2).to.deep.equal({ displayName: "reused-uid-2:198.51.100.20:fr-FR" });

      Object.freeze(fixture);
      const res3 = await createFn.run(fixture);
      expect(res3).to.deep.equal({ displayName: "reused-uid-2:198.51.100.20:fr-FR" });
    });
  });

  describe("beforeOperation", () => {
    it("should handle eventType and handler for before create events", () => {
      const fn = identity.beforeOperation("beforeCreate", () => Promise.resolve(), undefined);

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        blockingTrigger: BEFORE_CREATE_TRIGGER,
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("should handle eventType and handler for before sign in events", () => {
      const fn = identity.beforeOperation("beforeSignIn", () => Promise.resolve(), undefined);

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        blockingTrigger: BEFORE_SIGN_IN_TRIGGER,
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("should handle eventType and handler for before email events", () => {
      const fn = identity.beforeOperation("beforeSendEmail", () => Promise.resolve(), undefined);

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        blockingTrigger: BEFORE_EMAIL_TRIGGER,
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("should handle eventType and handler for before email events", () => {
      const fn = identity.beforeOperation("beforeSendEmail", () => Promise.resolve(), undefined);

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        blockingTrigger: BEFORE_EMAIL_TRIGGER,
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });
    it("should handle eventType, options, and handler for before create events", () => {
      const fn = identity.beforeOperation("beforeCreate", opts, () => Promise.resolve());

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        minInstances: 1,
        region: [REGION],
        blockingTrigger: {
          ...BEFORE_CREATE_TRIGGER,
          options: {
            ...BEFORE_CREATE_TRIGGER.options,
            accessToken: true,
          },
        },
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("should handle eventType, options, and handler for before sign in events", () => {
      const fn = identity.beforeOperation("beforeSignIn", opts, () => Promise.resolve());

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        minInstances: 1,
        region: [REGION],
        blockingTrigger: {
          ...BEFORE_SIGN_IN_TRIGGER,
          options: {
            ...BEFORE_SIGN_IN_TRIGGER.options,
            accessToken: true,
          },
        },
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });

    it("should handle eventType, options, and handler for before send email events", () => {
      const fn = identity.beforeOperation("beforeSendEmail", opts, () => Promise.resolve());

      expect(fn.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        minInstances: 1,
        region: [REGION],
        blockingTrigger: {
          ...BEFORE_EMAIL_TRIGGER,
        },
      });
      expect(fn.__requiredAPIs).to.deep.equal([
        {
          api: IDENTITY_TOOLKIT_API,
          reason: "Needed for auth blocking functions",
        },
      ]);
    });
  });

  describe("onUserCreated", () => {
    it("should create a function with only a handler", () => {
      const func = identity.onUserCreated(() => null);
      expect(func.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        eventTrigger: {
          eventType: "google.firebase.auth.user.v2.created",
          eventFilters: {},
          retry: false,
          region: "global",
        },
      });
    });

    it("should handle tenantId options", () => {
      const func = identity.onUserCreated({ tenantId: "my-tenant" }, () => null);
      expect(func.__endpoint.eventTrigger?.eventFilters?.tenantid).to.equal("my-tenant");
    });

    it("should handle IS_NOT_TENANT option", () => {
      let calledCount = 0;
      const func = identity.onUserCreated({ tenantId: identity.IS_NOT_TENANT }, () => {
        calledCount++;
        return null;
      });
      expect(func.__endpoint.eventTrigger?.eventFilters?.tenantid).to.be.undefined;

      // Should execute for non-tenant events
      func({
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id-1",
        type: "google.firebase.auth.user.v2.created",
        time: new Date().toISOString(),
        data: { uid: "user-1" },
      });
      expect(calledCount).to.equal(1);

      // Should ignore events that have a tenantid
      func({
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id-2",
        type: "google.firebase.auth.user.v2.created",
        time: new Date().toISOString(),
        data: { uid: "user-2" },
        tenantid: "some-tenant",
      } as unknown as identity.AuthEvent<identity.User>);
      expect(calledCount).to.equal(1);

      // Should also filter out tenant events in func.run across all mock formats
      func.run({
        tenantId: "some-tenant",
        data: { uid: "u3" },
      } as unknown as identity.AuthEvent<identity.User>);
      func.run({
        tenantid: "some-tenant",
        data: { uid: "u4" },
      } as unknown as identity.AuthEvent<identity.User>);
      func.run({
        user: { tenantId: "some-tenant", uid: "u5" },
      } as unknown as identity.AuthEvent<identity.User>);
      func.run({
        data: { tenantId: "some-tenant", uid: "u6" },
      } as unknown as identity.AuthEvent<identity.User>);
      expect(calledCount).to.equal(1);

      // Should execute in func.run when no tenantId is present
      func.run({
        data: { uid: "u7" },
      } as unknown as identity.AuthEvent<identity.User>);
      expect(calledCount).to.equal(2);
    });

    it("should populate project and tenantId on execution", () => {
      let called = false;
      const func = identity.onUserCreated((event) => {
        called = true;
        expect(event.project).to.equal("my-project");
        expect(event.tenantId).to.equal("my-tenant");
        expect(event.data.uid).to.equal("my-uid");
        expect(event.data.metadata.creationTime).to.equal("Sun, 01 Jan 2023 00:00:00 GMT");
        return null;
      });

      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id",
        type: "google.firebase.auth.user.v2.created",
        time: new Date().toISOString(),
        data: {
          uid: "my-uid",
          metadata: {
            createdAt: "2023-01-01T00:00:00Z",
          },
        } as any,
        tenantid: "my-tenant",
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    it("should handle source without project ID", () => {
      let called = false;
      const func = identity.onUserCreated((event) => {
        called = true;
        expect("project" in event).to.be.false;
        return null;
      });

      // This test case verifies defense against pathological changes or unexpected custom emulator event sources that we do not expect in production.
      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/something-else",
        id: "event-id",
        type: "google.firebase.auth.user.v2.created",
        time: new Date().toISOString(),
        data: {} as any,
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    it("should handle missing tenantid", () => {
      let called = false;
      const func = identity.onUserCreated((event) => {
        called = true;
        expect("tenantId" in event).to.be.false;
        return null;
      });

      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id",
        type: "google.firebase.auth.user.v2.created",
        time: new Date().toISOString(),
        data: {} as any,
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    it("should handle Expression for tenantId", () => {
      const param = defineString("MY_TENANT");
      const func = identity.onUserCreated({ tenantId: param }, () => null);
      expect(func.__endpoint.eventTrigger?.eventFilters?.tenantid).to.equal(param);
      clearParams();
    });

    it("should unpack user from protobuf v2 value envelope with normalized fields", () => {
      let called = false;
      const func = identity.onUserCreated((event) => {
        called = true;
        expect(event.data.uid).to.equal("1qEveruhwnbiG1B9taHIBMmOVE83");
        expect(event.data.email).to.equal("testuser@example.com");
        expect(event.data.emailVerified).to.be.true;
        expect(event.data.displayName).to.equal("Test User");
        expect(event.data.photoURL).to.equal("http://example.com/photo.jpg");
        expect(event.data.metadata.creationTime).to.equal("Sun, 01 Jan 2023 00:00:00 GMT");
        return null;
      });

      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id",
        type: "google.firebase.auth.user.v2.created",
        time: new Date().toISOString(),
        data: {
          value: {
            uid: "1qEveruhwnbiG1B9taHIBMmOVE83",
            email: "testuser@example.com",
            emailVerified: true,
            displayName: "Test User",
            photoURL: "http://example.com/photo.jpg",
            metadata: {
              createTime: "2023-01-01T00:00:00Z",
            },
          },
        } as any,
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    it("should normalize photoUrl (proto3 JSON) to photoURL", () => {
      let called = false;
      const func = identity.onUserCreated((event) => {
        called = true;
        expect(event.data.photoURL).to.equal("http://example.com/proto-photo.jpg");
        return null;
      });

      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id",
        type: "google.firebase.auth.user.v2.created",
        time: new Date().toISOString(),
        data: {
          value: {
            uid: "photo-uid",
            photoUrl: "http://example.com/proto-photo.jpg",
          },
        } as any,
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    it("should gracefully handle null/malformed raw.data without throwing", () => {
      let called = false;
      const func = identity.onUserCreated((event) => {
        called = true;
        expect(event.data).to.be.undefined;
        return null;
      });

      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id",
        type: "google.firebase.auth.user.v2.created",
        time: new Date().toISOString(),
        data: null as any,
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    it("should gracefully handle explicit { value: null } inside raw.data without throwing", () => {
      let called = false;
      const func = identity.onUserCreated((event) => {
        called = true;
        expect(event.data).to.be.undefined;
        return null;
      });

      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id",
        type: "google.firebase.auth.user.v2.created",
        time: new Date().toISOString(),
        data: { value: null } as any,
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    describe("v1-compatible getters", () => {
      it("should provide v1-compatible getters on the event object", () => {
        let capturedEvent: any;
        const func = identity.onUserCreated((e) => {
          capturedEvent = e;
        });

        const mockEvent = {
          specversion: "1.0" as const,
          source: "//identitytoolkit.googleapis.com/projects/my-project",
          id: "event-id",
          type: "google.firebase.auth.user.v2.created",
          time: "2023-01-01T00:00:00Z",
          data: {
            value: {
              uid: "user-uid-123",
              email: "test@example.com",
            },
          } as any,
        };

        func(mockEvent);

        expect(capturedEvent.context).to.deep.equal({
          eventId: "event-id",
          timestamp: "2023-01-01T00:00:00Z",
          eventType: "providers/firebase.auth/eventTypes/user.create",
          resource: {
            service: "firebaseauth.googleapis.com",
            name: "projects/my-project",
          },
          params: {},
        });

        expect(capturedEvent.user.uid).to.equal("user-uid-123");
        expect(capturedEvent.user.email).to.equal("test@example.com");
      });

      it("should support v1 destructuring assignment ({ user, context })", () => {
        let destructuredUser: any;
        let destructuredContext: any;
        const func = identity.onUserCreated(({ user, context }) => {
          destructuredUser = user;
          destructuredContext = context;
        });

        const mockEvent = {
          specversion: "1.0" as const,
          source: "//identitytoolkit.googleapis.com/projects/my-project",
          id: "event-id",
          type: "google.firebase.auth.user.v2.created",
          time: "2023-01-01T00:00:00Z",
          data: {
            value: {
              uid: "destructured-uid",
              email: "destructured@example.com",
            },
          } as any,
        };

        func(mockEvent);

        expect(destructuredUser.uid).to.equal("destructured-uid");
        expect(destructuredContext.eventId).to.equal("event-id");
      });

      it("preserves backward compatibility for user tests passing POJOs without v1 getters", async () => {
        const func = identity.onUserCreated((event) => {
          return event.data.uid;
        });

        const vanillaV2Event: identity.AuthEvent<identity.User> = {
          specversion: "1.0",
          source: "//identitytoolkit.googleapis.com/projects/my-project",
          id: "vanilla-id",
          type: "google.firebase.auth.user.v2.created",
          time: "2023-01-01T00:00:00Z",
          data: {
            uid: "vanilla-uid",
          } as any,
        };

        const result = await func.run(vanillaV2Event);
        expect(result).to.equal("vanilla-uid");
      });

      it("supports calling .run() on destructured handlers with vanilla POJO mock events", async () => {
        const func = identity.onUserCreated(({ user, context }) => {
          return { uid: user.uid, eventId: context.eventId };
        });

        const vanillaV2Event: identity.AuthEvent<identity.User> = {
          specversion: "1.0",
          source: "//identitytoolkit.googleapis.com/projects/my-project",
          id: "run-event-id",
          type: "google.firebase.auth.user.v2.created",
          time: "2023-01-01T00:00:00Z",
          data: {
            uid: "run-destructured-uid",
          } as any,
        };

        const result = await func.run(vanillaV2Event);
        expect(result).to.deep.equal({
          uid: "run-destructured-uid",
          eventId: "run-event-id",
        });
      });

      it("supports calling .run() with an object that already has user and context", async () => {
        const func = identity.onUserCreated(({ user, context }) => {
          return { uid: user.uid, eventId: context.eventId };
        });

        const directCompatObject = {
          user: { uid: "direct-uid" } as any,
          context: { eventId: "direct-event-id" } as any,
        };

        const result = await func.run(directCompatObject as any);
        expect(result).to.deep.equal({
          uid: "direct-uid",
          eventId: "direct-event-id",
        });
      });

      it("handles calling .run() with null or undefined gracefully", async () => {
        let received: any;
        const func = identity.onUserCreated((event) => {
          received = event;
          return "handled";
        });

        const resultNull = await func.run(null);
        expect(resultNull).to.equal("handled");
        expect(received).to.be.null;

        const resultUndef = await func.run(undefined);
        expect(resultUndef).to.equal("handled");
        expect(received).to.be.undefined;
      });
    });
  });

  describe("onUserDeleted", () => {
    it("should create a function with only a handler", () => {
      const func = identity.onUserDeleted(() => null);
      expect(func.__endpoint).to.deep.equal({
        ...MINIMAL_V2_ENDPOINT,
        platform: "gcfv2",
        labels: {},
        eventTrigger: {
          eventType: "google.firebase.auth.user.v2.deleted",
          eventFilters: {},
          retry: false,
          region: "global",
        },
      });
    });

    it("should handle tenantId options", () => {
      const func = identity.onUserDeleted({ tenantId: "my-tenant" }, () => null);
      expect(func.__endpoint.eventTrigger?.eventFilters?.tenantid).to.equal("my-tenant");
    });

    it("should handle IS_NOT_TENANT option", () => {
      let calledCount = 0;
      const func = identity.onUserDeleted({ tenantId: identity.IS_NOT_TENANT }, () => {
        calledCount++;
        return null;
      });
      expect(func.__endpoint.eventTrigger?.eventFilters?.tenantid).to.be.undefined;

      // Should execute for non-tenant events
      func({
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id-1",
        type: "google.firebase.auth.user.v2.deleted",
        time: new Date().toISOString(),
        data: { uid: "user-1" },
      });
      expect(calledCount).to.equal(1);

      // Should ignore events that have a tenantid
      func({
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id-2",
        type: "google.firebase.auth.user.v2.deleted",
        time: new Date().toISOString(),
        data: { uid: "user-2" },
        tenantid: "some-tenant",
      } as unknown as identity.AuthEvent<identity.User>);
      expect(calledCount).to.equal(1);

      // Should also filter out tenant events in func.run across all mock formats
      func.run({
        tenantId: "some-tenant",
        data: { uid: "u3" },
      } as unknown as identity.AuthEvent<identity.User>);
      func.run({
        tenantid: "some-tenant",
        data: { uid: "u4" },
      } as unknown as identity.AuthEvent<identity.User>);
      func.run({
        user: { tenantId: "some-tenant", uid: "u5" },
      } as unknown as identity.AuthEvent<identity.User>);
      func.run({
        data: { tenantId: "some-tenant", uid: "u6" },
      } as unknown as identity.AuthEvent<identity.User>);
      expect(calledCount).to.equal(1);

      // Should execute in func.run when no tenantId is present
      func.run({
        data: { uid: "u7" },
      } as unknown as identity.AuthEvent<identity.User>);
      expect(calledCount).to.equal(2);
    });

    it("should populate project and tenantId on execution", () => {
      let called = false;
      const func = identity.onUserDeleted((event) => {
        called = true;
        expect(event.project).to.equal("my-project");
        expect(event.tenantId).to.equal("my-tenant");
        expect(event.data.uid).to.equal("my-uid");
        expect(event.data.metadata.creationTime).to.equal("Sun, 01 Jan 2023 00:00:00 GMT");
        return null;
      });

      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id",
        type: "google.firebase.auth.user.v2.deleted",
        time: new Date().toISOString(),
        data: {
          uid: "my-uid",
          metadata: {
            createdAt: "2023-01-01T00:00:00Z",
          },
        } as any,
        tenantid: "my-tenant",
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    it("should unpack user from protobuf v2 oldValue envelope on execution", () => {
      let called = false;
      const func = identity.onUserDeleted((event) => {
        called = true;
        expect(event.data.uid).to.equal("my-deleted-uid");
        expect(event.data.email).to.equal("deleted@example.com");
        expect(event.data.metadata.creationTime).to.equal("Sun, 01 Jan 2023 00:00:00 GMT");
        return null;
      });

      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id",
        type: "google.firebase.auth.user.v2.deleted",
        time: new Date().toISOString(),
        data: {
          oldValue: {
            uid: "my-deleted-uid",
            email: "deleted@example.com",
            metadata: {
              createTime: "2023-01-01T00:00:00Z",
            },
          },
        } as any,
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    it("should unpack user from old_value (snake_case) envelope on execution", () => {
      let called = false;
      const func = identity.onUserDeleted((event) => {
        called = true;
        expect(event.data.uid).to.equal("snake-deleted-uid");
        expect(event.data.email).to.equal("snake-deleted@example.com");
        return null;
      });

      const mockEvent = {
        specversion: "1.0" as const,
        source: "//identitytoolkit.googleapis.com/projects/my-project",
        id: "event-id",
        type: "google.firebase.auth.user.v2.deleted",
        time: new Date().toISOString(),
        data: {
          old_value: {
            uid: "snake-deleted-uid",
            email: "snake-deleted@example.com",
          },
        } as any,
      };

      func(mockEvent);
      expect(called).to.be.true;
    });

    describe("v1-compatible getters", () => {
      it("should provide v1-compatible getters on the event object", () => {
        let capturedEvent: any;
        const func = identity.onUserDeleted((e) => {
          capturedEvent = e;
        });

        const mockEvent = {
          specversion: "1.0" as const,
          source: "//identitytoolkit.googleapis.com/projects/my-project",
          id: "event-id-del",
          type: "google.firebase.auth.user.v2.deleted",
          time: "2023-01-01T00:00:00Z",
          data: {
            oldValue: {
              uid: "user-uid-del",
              email: "del@example.com",
            },
          } as any,
        };

        func(mockEvent);

        expect(capturedEvent.context).to.deep.equal({
          eventId: "event-id-del",
          timestamp: "2023-01-01T00:00:00Z",
          eventType: "providers/firebase.auth/eventTypes/user.delete",
          resource: {
            service: "firebaseauth.googleapis.com",
            name: "projects/my-project",
          },
          params: {},
        });

        expect(capturedEvent.user.uid).to.equal("user-uid-del");
        expect(capturedEvent.user.email).to.equal("del@example.com");
      });

      it("should support v1 destructuring assignment ({ user, context })", () => {
        let destructuredUser: any;
        let destructuredContext: any;
        const func = identity.onUserDeleted(({ user, context }) => {
          destructuredUser = user;
          destructuredContext = context;
        });

        const mockEvent = {
          specversion: "1.0" as const,
          source: "//identitytoolkit.googleapis.com/projects/my-project",
          id: "event-id-del",
          type: "google.firebase.auth.user.v2.deleted",
          time: "2023-01-01T00:00:00Z",
          data: {
            oldValue: {
              uid: "destructured-del-uid",
            },
          } as any,
        };

        func(mockEvent);

        expect(destructuredUser.uid).to.equal("destructured-del-uid");
        expect(destructuredContext.eventType).to.equal(
          "providers/firebase.auth/eventTypes/user.delete"
        );
      });

      it("supports calling .run() on destructured handlers with vanilla POJO mock events", async () => {
        const func = identity.onUserDeleted(({ user, context }) => {
          return { uid: user.uid, eventType: context.eventType };
        });

        const vanillaV2Event: identity.AuthEvent<identity.User> = {
          specversion: "1.0",
          source: "//identitytoolkit.googleapis.com/projects/my-project",
          id: "run-del-event-id",
          type: "google.firebase.auth.user.v2.deleted",
          time: "2023-01-01T00:00:00Z",
          data: {
            uid: "run-destructured-del-uid",
          } as any,
        };

        const result = await func.run(vanillaV2Event);
        expect(result).to.deep.equal({
          uid: "run-destructured-del-uid",
          eventType: "providers/firebase.auth/eventTypes/user.delete",
        });
      });
    });
  });

  describe("getOpts", () => {
    it("should parse an empty object", () => {
      const internalOpts = identity.getOpts({});

      expect(internalOpts).to.deep.equal({
        opts: {},
        accessToken: false,
        idToken: false,
        refreshToken: false,
      });
    });

    it("should parse global options", () => {
      const internalOpts = identity.getOpts({ region: "us-central1", cpu: 2 });

      expect(internalOpts).to.deep.equal({
        opts: {
          region: "us-central1",
          cpu: 2,
        },
        accessToken: false,
        idToken: false,
        refreshToken: false,
      });
    });

    it("should a full options", () => {
      const internalOpts = identity.getOpts({
        region: "us-central1",
        cpu: 2,
        accessToken: true,
        idToken: false,
        refreshToken: true,
      });

      expect(internalOpts).to.deep.equal({
        opts: {
          region: "us-central1",
          cpu: 2,
        },
        accessToken: true,
        idToken: false,
        refreshToken: true,
      });
    });
  });
});
