export type ZhihuOAuthProfile = {
  uid: string;
  hashId: string;
  fullname: string;
  avatarUrl: string | null;
  headline: string;
  profileUrl: string | null;
};

export type ZhihuOAuthSession =
  | {
      ok: true;
      configured: boolean;
      authenticated: true;
      profile: ZhihuOAuthProfile;
      expiresAt: string;
    }
  | {
      ok: true;
      configured: boolean;
      authenticated: false;
      reason?: "EXPIRED" | "REVOKED";
    }
  | {
      ok: false;
      error: {
        code: "DATABASE_UNAVAILABLE" | "DATABASE_ERROR";
        message: string;
      };
    };
