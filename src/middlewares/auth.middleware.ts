// src/middlewares/auth.middleware.ts
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

// ExpressのRequest型にuserプロパティを拡張
export interface AuthUserPayload {
  userId: string;
  role: "admin" | "staff" | "auditor";
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}

const VALID_ROLES = new Set<AuthUserPayload["role"]>(["admin", "staff", "auditor"]);

const isAuthUserPayload = (payload: unknown): payload is AuthUserPayload => {
  if (typeof payload !== "object" || payload === null) {
    return false;
  }
  const record = payload as Record<string, unknown>;
  return (
    typeof record.userId === "string" &&
    record.userId.length > 0 &&
    typeof record.role === "string" &&
    VALID_ROLES.has(record.role as AuthUserPayload["role"])
  );
};

// Cookie内のJWTを検証してリクエストコンテキストにユーザー情報を注入
export const authenticateJWT = (req: Request, res: Response, next: NextFunction) => {
  const token = req.cookies?.auth_token;
  if (!token) {
    return res.status(401).json({ error: "認証が必要です" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string, {
      algorithms: ["HS256"],
    });
    if (!isAuthUserPayload(decoded)) {
      return res.status(401).json({ error: "セッションの有効期限が切れているか無効です" });
    }
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: "セッションの有効期限が切れているか無効です" });
  }
};
