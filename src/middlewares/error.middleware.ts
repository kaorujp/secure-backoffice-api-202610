// src/middlewares/error.middleware.ts
import { Request, Response, NextFunction } from "express";

// サーバー内部の詳細エラーを隠蔽し、安全なレスポンスのみを返す統一エラーハンドラー
export const errorHandler = (err: Error, req: Request, res: Response, next: NextFunction) => {
  const httpErr = err as Error & { status?: number; type?: string };

  // express.json() 由来の不正JSONパースエラーはクライアント起因(400)として返却
  if (err instanceof SyntaxError && (httpErr.status === 400 || "body" in err)) {
    return res.status(400).json({
      error: "リクエストボディのJSON形式が不正です",
    });
  }

  // リクエストボディのサイズ上限超過(100kb超)は413として返却
  if (httpErr.type === "entity.too.large" || httpErr.status === 413) {
    return res.status(413).json({
      error: "リクエストボディのサイズが上限を超えています",
    });
  }

  // サーバー内部コンソールにのみスタックトレース等の詳細を出力
  console.error(`[SECURITY ERROR] ${new Date().toISOString()} - ${err.stack}`);

  // クライアント側には内部情報を漏洩させず固定メッセージのみを返却
  res.status(500).json({
    error: "サーバー内部で予期せぬエラーが発生しました。管理者にお問い合わせください。",
  });
};