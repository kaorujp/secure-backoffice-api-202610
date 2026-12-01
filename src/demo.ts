// ブラウザからAPI仕様とRBAC・マスキング動作を確認できるデモUI（Helmet CSP準拠のため外部CSS/JSとして配信）

export const demoHtml = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Secure Backoffice API | 検証コンソール</title>
  <link rel="stylesheet" href="/demo.css" />
  <script src="/demo.js" defer></script>
</head>
<body>
  <header class="header">
    <div class="container">
      <h1>Secure Backoffice API</h1>
      <p class="subtitle">RBAC・動的データマスキング・改ざん防止監査ログを備えた顧客管理REST API</p>
      <div class="badges">
        <span class="badge">Argon2id</span>
        <span class="badge">JWT (HS256 / HttpOnly)</span>
        <span class="badge">RBAC (admin / staff / auditor)</span>
        <span class="badge">Helmet CSP</span>
        <span class="badge">Rate Limit</span>
      </div>
    </div>
  </header>

  <main class="container grid">
    <section class="card">
      <h2>1. 認証（ログイン / ログアウト）</h2>
      <p class="hint">ロールを切り替えて、権限やマスキングの違いを確認できます。</p>
      <div class="preset-buttons">
        <button type="button" class="btn-secondary" data-preset="admin">admin を入力</button>
        <button type="button" class="btn-secondary" data-preset="staff">staff を入力</button>
        <button type="button" class="btn-secondary" data-preset="auditor">auditor を入力</button>
      </div>
      <form id="login-form" class="form">
        <label>メールアドレス
          <input type="email" id="login-email" required placeholder="admin@example.com" />
        </label>
        <label>パスワード
          <input type="password" id="login-password" required placeholder="パスワード" />
        </label>
        <div class="actions">
          <button type="submit" class="btn-primary">ログイン</button>
          <button type="button" id="logout-btn" class="btn-danger">ログアウト</button>
        </div>
      </form>
      <div id="auth-status" class="status-box">未ログイン（Cookieなし）</div>
    </section>

    <section class="card">
      <h2>2. 顧客の新規登録（POST /api/customers）</h2>
      <p class="hint">admin / staff は登録可能。auditor は 403 Forbidden でブロックされます。</p>
      <form id="create-form" class="form">
        <label>氏名
          <input type="text" id="cust-name" required placeholder="テスト 太郎" />
        </label>
        <label>メールアドレス
          <input type="email" id="cust-email" required placeholder="taro@example.com" />
        </label>
        <label>電話番号
          <input type="text" id="cust-phone" required placeholder="090-1234-5678" />
        </label>
        <label>住所（任意）
          <input type="text" id="cust-address" placeholder="東京都新宿区" />
        </label>
        <button type="submit" class="btn-primary">顧客を登録</button>
      </form>
    </section>

    <section class="card full-width">
      <div class="section-head">
        <h2>3. 顧客一覧（GET /api/customers）</h2>
        <button type="button" id="load-customers-btn" class="btn-primary">一覧を読み込む</button>
      </div>
      <p class="hint">admin は生データ、staff / auditor はメールと電話番号が自動マスキングされます（削除は admin のみ許可）。</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>氏名</th>
              <th>メールアドレス</th>
              <th>電話番号</th>
              <th>住所</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody id="customers-tbody">
            <tr><td colspan="5" class="empty">「一覧を読み込む」を押してください</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card full-width">
      <h2>4. 実行ログ・APIレスポンス</h2>
      <pre id="api-log" class="log-box">APIリクエストの結果がここに表示されます。</pre>
    </section>
  </main>
</body>
</html>`;

export const demoCss = `* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: #f4f6f9;
  color: #1f2937;
  line-height: 1.5;
}
.container {
  max-width: 1080px;
  margin: 0 auto;
  padding: 0 16px;
}
.header {
  background: #0f172a;
  color: #f8fafc;
  padding: 24px 0;
  margin-bottom: 24px;
}
.header h1 { margin: 0 0 6px; font-size: 24px; }
.subtitle { margin: 0 0 12px; color: #cbd5e1; font-size: 14px; }
.badges { display: flex; flex-wrap: wrap; gap: 8px; }
.badge {
  background: #1e293b;
  border: 1px solid #334155;
  color: #93c5fd;
  padding: 2px 10px;
  border-radius: 9999px;
  font-size: 12px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
  padding-bottom: 40px;
}
.card {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 18px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}
.full-width { grid-column: 1 / -1; }
h2 { margin: 0 0 8px; font-size: 17px; color: #0f172a; }
.hint { margin: 0 0 12px; font-size: 13px; color: #6b7280; }
.preset-buttons { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.form { display: flex; flex-direction: column; gap: 10px; }
.form label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; font-weight: 600; }
.form input {
  padding: 8px 10px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 14px;
}
.actions { display: flex; gap: 8px; margin-top: 4px; }
button {
  cursor: pointer;
  border: none;
  border-radius: 6px;
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
}
.btn-primary { background: #2563eb; color: #fff; }
.btn-primary:hover { background: #1d4ed8; }
.btn-secondary { background: #e2e8f0; color: #1e293b; }
.btn-secondary:hover { background: #cbd5e1; }
.btn-danger { background: #dc2626; color: #fff; }
.btn-danger:hover { background: #b91c1c; }
.btn-small { padding: 4px 8px; font-size: 12px; margin-right: 4px; }
.status-box {
  margin-top: 12px;
  padding: 10px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  font-size: 13px;
}
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
th, td { padding: 8px 10px; border-bottom: 1px solid #e5e7eb; text-align: left; }
th { background: #f8fafc; font-weight: 600; }
.empty { text-align: center; color: #6b7280; padding: 18px; }
.log-box {
  background: #0f172a;
  color: #e2e8f0;
  padding: 12px;
  border-radius: 8px;
  overflow-x: auto;
  font-size: 12px;
  margin: 0;
  max-height: 260px;
}`;

export const demoJs = `const presets = {
  admin: { email: "admin@example.com", password: "AdminPassword123!" },
  staff: { email: "staff@example.com", password: "StaffPassword123!" },
  auditor: { email: "auditor@example.com", password: "AuditorPassword123!" },
};

const logEl = document.getElementById("api-log");
const authStatusEl = document.getElementById("auth-status");
const tbodyEl = document.getElementById("customers-tbody");

function writeLog(method, url, status, data) {
  const time = new Date().toLocaleTimeString("ja-JP");
  logEl.textContent = "[" + time + "] " + method + " " + url + " -> HTTP " + status + "\\n" + JSON.stringify(data, null, 2);
}

async function callApi(method, url, body) {
  const options = {
    method,
    credentials: "same-origin",
    headers: {},
  };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  writeLog(method, url, res.status, data);
  return { status: res.status, data };
}

document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const role = btn.getAttribute("data-preset");
    const target = presets[role];
    if (!target) return;
    document.getElementById("login-email").value = target.email;
    document.getElementById("login-password").value = target.password;
  });
});

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const { status, data } = await callApi("POST", "/api/auth/login", { email, password });
  if (status === 200 && data.user) {
    authStatusEl.textContent = "ログイン中: " + data.user.email + "（ロール: " + data.user.role + "）";
    await loadCustomers();
  }
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  const { status } = await callApi("POST", "/api/auth/logout");
  if (status === 200) {
    authStatusEl.textContent = "未ログイン（Cookie削除済み）";
    tbodyEl.innerHTML = '<tr><td colspan="5" class="empty">ログアウトしました</td></tr>';
  }
});

document.getElementById("create-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("cust-name").value.trim();
  const email = document.getElementById("cust-email").value.trim();
  const phone = document.getElementById("cust-phone").value.trim();
  const address = document.getElementById("cust-address").value.trim();
  const payload = address ? { name, email, phone, address } : { name, email, phone };
  const { status } = await callApi("POST", "/api/customers", payload);
  if (status === 201) {
    e.target.reset();
    await loadCustomers();
  }
});

async function loadCustomers() {
  const { status, data } = await callApi("GET", "/api/customers?limit=20&offset=0");
  if (status !== 200 || !Array.isArray(data.customers)) {
    return;
  }
  if (data.customers.length === 0) {
    tbodyEl.innerHTML = '<tr><td colspan="5" class="empty">顧客データがありません</td></tr>';
    return;
  }
  tbodyEl.innerHTML = "";
  data.customers.forEach((c) => {
    const tr = document.createElement("tr");

    const tdName = document.createElement("td");
    tdName.textContent = c.name;
    const tdEmail = document.createElement("td");
    tdEmail.textContent = c.email;
    const tdPhone = document.createElement("td");
    tdPhone.textContent = c.phone;
    const tdAddr = document.createElement("td");
    tdAddr.textContent = c.address || "-";

    const tdOps = document.createElement("td");
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-danger btn-small";
    delBtn.textContent = "削除";
    delBtn.addEventListener("click", async () => {
      const res = await callApi("DELETE", "/api/customers/" + c.id);
      if (res.status === 200) {
        await loadCustomers();
      }
    });
    tdOps.appendChild(delBtn);

    tr.append(tdName, tdEmail, tdPhone, tdAddr, tdOps);
    tbodyEl.appendChild(tr);
  });
}

document.getElementById("load-customers-btn").addEventListener("click", loadCustomers);
`;
