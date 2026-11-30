import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import { users, customers, auditLogs } from "../src/db/schema";
import { hashPassword } from "../src/services/auth.service";
import { maskCustomerData } from "../src/services/customer.service";

// テスト用環境変数をappインポート前にセット
vi.hoisted(() => {
  process.env.DATABASE_URL =
    process.env.DATABASE_URL || "postgresql://test:test@localhost:5432/testdb";
  process.env.JWT_SECRET =
    process.env.JWT_SECRET || "test-jwt-secret-key-at-least-32-characters-long";
  process.env.NODE_ENV = "test";
});

// インメモリストア（Neon DBをモックし再現性のある結合テストを実現）
type MockUser = {
  id: string;
  email: string;
  passwordHash: string;
  role: "admin" | "staff" | "auditor";
  createdAt: Date;
  updatedAt: Date;
};

type MockCustomer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type MockAuditLog = {
  id: string;
  userId: string | null;
  action: string;
  target: string;
  details: string | null;
  ipAddress: string;
  createdAt: Date;
};

const store = vi.hoisted(() => ({
  users: [] as MockUser[],
  customers: [] as MockCustomer[],
  auditLogs: [] as MockAuditLog[],
}));

// eq(col, val) などのDrizzle条件を簡易判定するモック
vi.mock("drizzle-orm", async () => {
  const actual = await vi.importActual<typeof import("drizzle-orm")>("drizzle-orm");
  return {
    ...actual,
    eq: (column: { name?: string }, value: unknown) => ({
      __mockEq: true,
      columnName: column?.name,
      value,
    }),
  };
});

vi.mock("../src/db", () => {
  const applyWhere = <T extends Record<string, unknown>>(
    rows: T[],
    cond?: { __mockEq?: boolean; columnName?: string; value?: unknown }
  ): T[] => {
    if (!cond || !cond.__mockEq) return rows;
    if (cond.columnName === "email") {
      return rows.filter((r) => r.email === cond.value);
    }
    if (cond.columnName === "id") {
      return rows.filter((r) => r.id === cond.value);
    }
    return rows;
  };

  return {
    db: {
      select: () => ({
        from: (table: unknown) => {
          let rows: Record<string, unknown>[] =
            table === users
              ? [...store.users]
              : table === customers
                ? [...store.customers]
                : [...store.auditLogs];

          const chain = {
            where: (cond: { __mockEq?: boolean; columnName?: string; value?: unknown }) => {
              rows = applyWhere(rows, cond);
              return chain;
            },
            orderBy: () => chain,
            limit: (n: number) => {
              rows = rows.slice(0, n);
              return chain;
            },
            offset: (n: number) => {
              rows = rows.slice(n);
              return chain;
            },
            then: (resolve: (val: unknown) => void) => resolve(rows),
          };
          return chain;
        },
      }),
      insert: (table: unknown) => ({
        values: (val: Record<string, unknown>) => {
          const now = new Date();
          const record = {
            id: crypto.randomUUID(),
            createdAt: now,
            updatedAt: now,
            ...val,
          };

          if (table === customers) {
            store.customers.push(record as MockCustomer);
          } else if (table === auditLogs) {
            store.auditLogs.push(record as MockAuditLog);
          } else if (table === users) {
            store.users.push(record as MockUser);
          }

          return {
            returning: async () => [record],
            then: (resolve: (v: unknown) => void) => resolve([record]),
          };
        },
      }),
      update: (table: unknown) => ({
        set: (updates: Record<string, unknown>) => ({
          where: (cond: { __mockEq?: boolean; columnName?: string; value?: unknown }) => ({
            returning: async () => {
              if (table !== customers) return [];
              const target = applyWhere(store.customers, cond)[0];
              if (!target) return [];
              Object.assign(target, updates);
              return [target];
            },
          }),
        }),
      }),
      delete: (table: unknown) => ({
        where: (cond: { __mockEq?: boolean; columnName?: string; value?: unknown }) => ({
          returning: async () => {
            if (table !== customers) return [];
            const idx = store.customers.findIndex((c) => c.id === cond.value);
            if (idx === -1) return [];
            const [removed] = store.customers.splice(idx, 1);
            return [removed];
          },
        }),
      }),
    },
  };
});

import app from "../src/app";

describe("Secure Backoffice API Integration Tests", () => {
  let adminCookie: string;
  let staffCookie: string;
  let auditorCookie: string;
  let passwordHash: string;

  const sampleCustomerId = "11111111-1111-4111-8111-111111111111";

  beforeAll(async () => {
    passwordHash = await hashPassword("Password123!");
    store.users = [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        email: "admin@example.com",
        passwordHash,
        role: "admin",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        email: "staff@example.com",
        passwordHash,
        role: "staff",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        email: "auditor@example.com",
        passwordHash,
        role: "auditor",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    const loginAs = async (email: string, ip: string) => {
      const res = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", ip)
        .send({ email, password: "Password123!" });
      return res.headers["set-cookie"]?.[0] ?? "";
    };

    adminCookie = await loginAs("admin@example.com", "10.0.0.1");
    staffCookie = await loginAs("staff@example.com", "10.0.0.2");
    auditorCookie = await loginAs("auditor@example.com", "10.0.0.3");
  });

  beforeEach(() => {
    store.customers = [
      {
        id: sampleCustomerId,
        name: "山田 太郎",
        email: "taro@example.com",
        phone: "090-1234-5678",
        address: "東京都渋谷区",
        createdAt: new Date("2026-11-01T00:00:00Z"),
        updatedAt: new Date("2026-11-01T00:00:00Z"),
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "佐藤 花子",
        email: "a@example.com",
        phone: "03-1111-2222",
        address: null,
        createdAt: new Date("2026-11-02T00:00:00Z"),
        updatedAt: new Date("2026-11-02T00:00:00Z"),
      },
    ];

    store.auditLogs = [];
  });

  describe("HTTP Security & Error Handling", () => {
    it("GET / でヘルスチェックが成功し、helmetヘッダーが付与されX-Powered-Byが隠蔽されること", async () => {
      const res = await request(app).get("/");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: "ok", service: "secure-backoffice-api" });
      expect(res.headers["x-powered-by"]).toBeUndefined();
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
    });

    it("未定義ルートで404 JSONが返ること", async () => {
      const res = await request(app).get("/api/non-existent");
      expect(res.status).toBe(404);
      expect(res.body.error).toBeDefined();
    });

    it("不正なJSONボディ送信時に500ではなく400が返ること", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .set("Content-Type", "application/json")
        .send('{"email": ');
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("リクエストボディのJSON形式が不正です");
    });
  });

  describe("Authentication, JWT & Logout", () => {
    it("未認証リクエストは401で拒否されること", async () => {
      const res = await request(app).get("/api/customers");
      expect(res.status).toBe(401);
    });

    it("改ざんされたJWT Cookieは401で拒否されること", async () => {
      const fakeToken = jwt.sign(
        { userId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", role: "admin" },
        "wrong-secret-key-that-does-not-match-32chars",
        { algorithm: "HS256" }
      );
      const res = await request(app)
        .get("/api/customers")
        .set("Cookie", [`auth_token=${fakeToken}`]);
      expect(res.status).toBe(401);
    });

    it("存在しないユーザーでのログイン失敗時も401を返し匿名監査ログが記録されること", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", "10.0.0.10")
        .send({ email: "nobody@example.com", password: "Password123!" });

      expect(res.status).toBe(401);
      await new Promise((r) => setTimeout(r, 20));
      const failedLog = store.auditLogs.find(
        (l) => l.action === "LOGIN_FAILED" && l.userId === null
      );
      expect(failedLog).toBeDefined();
    });

    it("ログイン時にHttpOnly・SameSite=Strict Cookieが発行され、ログアウトで削除されること", async () => {
      expect(adminCookie).toContain("HttpOnly");
      expect(adminCookie).toContain("SameSite=Strict");

      const logoutRes = await request(app)
        .post("/api/auth/logout")
        .set("Cookie", [adminCookie]);

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.headers["set-cookie"]?.[0]).toContain("auth_token=;");
      await new Promise((r) => setTimeout(r, 20));
      expect(store.auditLogs.some((l) => l.action === "LOGOUT")).toBe(true);
    });
  });

  describe("RBAC & Dynamic Data Masking", () => {
    it("adminは一覧・登録・詳細・更新・削除すべて可能で生データが返ること", async () => {
      const listRes = await request(app)
        .get("/api/customers")
        .set("Cookie", [adminCookie]);
      expect(listRes.status).toBe(200);
      expect(listRes.body.customers[0].email).toBe("taro@example.com");
      expect(listRes.body.customers[0].phone).toBe("090-1234-5678");

      const createRes = await request(app)
        .post("/api/customers")
        .set("Cookie", [adminCookie])
        .send({
          name: "新規 顧客",
          email: "new@example.com",
          phone: "080-9999-8888",
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.customer.email).toBe("new@example.com");

      const delRes = await request(app)
        .delete(`/api/customers/${sampleCustomerId}`)
        .set("Cookie", [adminCookie]);
      expect(delRes.status).toBe(200);
    });

    it("staffはGET/POST/PUTでマスクされたデータを受け取り、DELETEは403で拒否されること", async () => {
      const getRes = await request(app)
        .get(`/api/customers/${sampleCustomerId}`)
        .set("Cookie", [staffCookie]);
      expect(getRes.status).toBe(200);
      expect(getRes.body.customer.email).toBe("t***@example.com");
      expect(getRes.body.customer.phone).toBe("***-****-5678");

      const createRes = await request(app)
        .post("/api/customers")
        .set("Cookie", [staffCookie])
        .send({
          name: "田中 一郎",
          email: "ichiro@example.com",
          phone: "090-1111-2222",
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.customer.email).toBe("i*****@example.com");
      expect(createRes.body.customer.phone).toBe("***-****-2222");

      const delRes = await request(app)
        .delete(`/api/customers/${sampleCustomerId}`)
        .set("Cookie", [staffCookie]);
      expect(delRes.status).toBe(403);
    });

    it("auditorは参照のみ可能（マスク付き）で、POST/PUT/DELETEは403で拒否されること", async () => {
      const listRes = await request(app)
        .get("/api/customers")
        .set("Cookie", [auditorCookie]);
      expect(listRes.status).toBe(200);
      expect(listRes.body.customers[1].email).toBe("*@example.com");

      const postRes = await request(app)
        .post("/api/customers")
        .set("Cookie", [auditorCookie])
        .send({ name: "x", email: "x@example.com", phone: "090-0000-0000" });
      expect(postRes.status).toBe(403);

      const putRes = await request(app)
        .put(`/api/customers/${sampleCustomerId}`)
        .set("Cookie", [auditorCookie])
        .send({ name: "更新" });
      expect(putRes.status).toBe(403);

      const delRes = await request(app)
        .delete(`/api/customers/${sampleCustomerId}`)
        .set("Cookie", [auditorCookie]);
      expect(delRes.status).toBe(403);
    });

    it("4桁以下の電話番号も全桁マスクされること", () => {
      const masked = maskCustomerData({
        id: "id",
        name: "テスト",
        email: "a@example.com",
        phone: "1234",
        address: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      expect(masked.phone).toBe("****");
      expect(masked.email).toBe("*@example.com");
    });
  });

  describe("Validation, IDOR & Pagination", () => {
    it("不正なUUIDパラメータは400で拒否されること", async () => {
      const res = await request(app)
        .get("/api/customers/not-a-uuid")
        .set("Cookie", [adminCookie]);
      expect(res.status).toBe(400);
    });

    it("存在しない有効UUIDは404が返ること", async () => {
      const res = await request(app)
        .get("/api/customers/99999999-9999-4999-8999-999999999999")
        .set("Cookie", [adminCookie]);
      expect(res.status).toBe(404);
    });

    it("ページネーション（limit/offset）が機能し、不正値は400になること", async () => {
      const okRes = await request(app)
        .get("/api/customers?limit=1&offset=0")
        .set("Cookie", [adminCookie]);
      expect(okRes.status).toBe(200);
      expect(okRes.body.customers).toHaveLength(1);
      expect(okRes.body.pagination).toEqual({ limit: 1, offset: 0 });

      const badRes = await request(app)
        .get("/api/customers?limit=-1")
        .set("Cookie", [adminCookie]);
      expect(badRes.status).toBe(400);
    });

    it("桁数不足の電話番号など不正入力は400になること", async () => {
      const res = await request(app)
        .post("/api/customers")
        .set("Cookie", [adminCookie])
        .send({
          name: "不正太郎",
          email: "valid@example.com",
          phone: "090",
        });
      expect(res.status).toBe(400);
    });
  });

  describe("Rate Limiting", () => {
    it("同一IPからログインを5回超過して試行すると6回目で429が返ること", async () => {
      const attackerIp = "203.0.113.50";
      for (let i = 0; i < 5; i++) {
        const res = await request(app)
          .post("/api/auth/login")
          .set("X-Forwarded-For", attackerIp)
          .send({ email: "admin@example.com", password: "WrongPassword!" });
        expect(res.status).toBe(401);
      }

      const blockedRes = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", attackerIp)
        .send({ email: "admin@example.com", password: "WrongPassword!" });
      expect(blockedRes.status).toBe(429);
    });
  });
});
