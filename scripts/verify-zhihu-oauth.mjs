import assert from "node:assert/strict";
import {
  buildZhihuAuthorizeUrl,
  parseZhihuOAuthTokenPayload,
  parseZhihuOAuthUserPayload,
  sanitizeZhihuOAuthReturnTo,
} from "../lib/zhihu-oauth-protocol.ts";

const authorizeUrl = buildZhihuAuthorizeUrl(
  {
    appId: "200",
    redirectUri:
      "https://zhiyin-questionverse-team.netlify.app/api/auth/zhihu/callback",
    authorizeUrl: "https://openapi.zhihu.com/authorize",
  },
  "state-value",
);
assert.equal(authorizeUrl.origin, "https://openapi.zhihu.com");
assert.equal(authorizeUrl.searchParams.get("app_id"), "200");
assert.equal(authorizeUrl.searchParams.get("response_type"), "code");
assert.equal(authorizeUrl.searchParams.get("state"), "state-value");
assert.equal(
  authorizeUrl.searchParams.get("redirect_uri"),
  "https://zhiyin-questionverse-team.netlify.app/api/auth/zhihu/callback",
);

assert.equal(sanitizeZhihuOAuthReturnTo("/me?tab=records"), "/me?tab=records");
assert.equal(sanitizeZhihuOAuthReturnTo("//evil.example"), "/me");
assert.equal(sanitizeZhihuOAuthReturnTo("https://evil.example"), "/me");
assert.equal(sanitizeZhihuOAuthReturnTo("/\\evil.example"), "/me");

const token = parseZhihuOAuthTokenPayload(
  JSON.stringify({
    data: {
      access_token: "oauth-token",
      token_type: "Bearer",
      expires_in: 3600,
    },
    code: 20000,
  }),
);
assert.equal(token.accessToken, "oauth-token");
assert.equal(token.expiresIn, 3600);
assert.throws(() => parseZhihuOAuthTokenPayload("{}"));

const profile = parseZhihuOAuthUserPayload(
  '{"uid":123456789012345678,"hash_id":"hash-user","fullname":"测试用户","headline":"探索者","avatar_path":"https://picx.zhimg.com/avatar.jpg","url":"https://openapi.zhihu.com/users/123456789012345678"}',
);
assert.equal(profile.uid, "123456789012345678");
assert.equal(profile.hashId, "hash-user");
assert.equal(profile.fullname, "测试用户");
assert.equal(profile.avatarUrl, "https://picx.zhimg.com/avatar.jpg");
assert.equal(
  parseZhihuOAuthUserPayload(
    JSON.stringify({
      uid: "123456789012345678",
      fullname: "测试用户",
      avatar_path: "https://evil.example/avatar.jpg",
    }),
  ).avatarUrl,
  null,
);
assert.throws(() =>
  parseZhihuOAuthUserPayload(
    JSON.stringify({ code: 404, data: "User don't exist" }),
  ),
);

console.log(
  JSON.stringify(
    {
      ok: true,
      checks: [
        "authorize URL",
        "returnTo open-redirect guard",
        "token response",
        "int64 uid preservation",
        "profile validation",
      ],
    },
    null,
    2,
  ),
);
