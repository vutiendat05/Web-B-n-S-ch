require("dotenv").config();
const express = require("express");
const path = require("path");
const sql = require("mssql");
const crypto = require("crypto");
const { promisify } = require("util");
const scrypt = promisify(crypto.scrypt);

const app = express();
app.use(express.json({ limit: "100kb" }));

// Phiên đăng nhập lưu trong bộ nhớ: phù hợp chạy local/đồ án, sẽ mất khi restart server.
const sessions = new Map();
const SESSION_COOKIE = "moc_session";
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;

function readSessionToken(req) {
  const cookies = String(req.headers.cookie || "").split(";");
  const entry = cookies.map(x => x.trim()).find(x => x.startsWith(SESSION_COOKIE + "="));
  return entry ? decodeURIComponent(entry.slice(SESSION_COOKIE.length + 1)) : "";
}
function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL / 1000}${secure}`);
}
function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}
app.use((req, res, next) => {
  const token = readSessionToken(req);
  const session = token && sessions.get(token);
  if (session && session.expiresAt > Date.now()) {
    req.authUser = session.user;
    session.expiresAt = Date.now() + SESSION_TTL;
  } else if (token) {
    sessions.delete(token);
  }
  next();
});
app.use(express.static(path.join(__dirname, "public")));

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}
async function verifyPassword(password, storedHash) {
  const [algorithm, saltHex, hashHex] = String(storedHash || "").split("$");
  if (algorithm !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
function startUserSession(req, res, user) {
  const token = crypto.randomBytes(32).toString("base64url");
  sessions.set(token, {
    user: { id: user.Id, fullName: user.FullName, email: user.Email },
    expiresAt: Date.now() + SESSION_TTL
  });
  req.authUser = sessions.get(token).user;
  setSessionCookie(res, token);
}

// Đăng ký tài khoản mới.
app.post("/api/auth/register", async (req, res) => {
  const fullName = String(req.body?.fullName || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (fullName.length < 2 || fullName.length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      password.length < 8 || Buffer.byteLength(password, "utf8") > 128) {
    return res.status(400).json({ message: "Vui lòng nhập họ tên hợp lệ, email đúng định dạng và mật khẩu từ 8 đến 128 byte." });
  }
  try {
    const passwordHash = await hashPassword(password);
    const pool = await getPool();
    const result = await pool.request()
      .input("fullName", sql.NVarChar(100), fullName)
      .input("email", sql.NVarChar(254), email)
      .input("passwordHash", sql.NVarChar(255), passwordHash)
      .query(`INSERT INTO dbo.Users(FullName, Email, PasswordHash)
        OUTPUT INSERTED.Id, INSERTED.FullName, INSERTED.Email
        VALUES(@fullName, @email, @passwordHash)`);
    startUserSession(req, res, result.recordset[0]);
    res.status(201).json({ user: req.authUser, message: "Đăng ký tài khoản thành công." });
  } catch (error) {
    if (error.number === 2627 || error.number === 2601) {
      return res.status(409).json({ message: "Email này đã được đăng ký." });
    }
    console.error("POST /api/auth/register:", error.message);
    res.status(503).json({ message: "Không thể đăng ký lúc này. Hãy kiểm tra kết nối cơ sở dữ liệu." });
  }
});

// Đăng nhập.
app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!email || !password || email.length > 254 || password.length > 128) {
    return res.status(400).json({ message: "Vui lòng nhập email và mật khẩu." });
  }
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("email", sql.NVarChar(254), email)
      .query("SELECT TOP 1 Id, FullName, Email, PasswordHash FROM dbo.Users WHERE Email = @email");
    const user = result.recordset[0];
    if (!user || !(await verifyPassword(password, user.PasswordHash))) {
      return res.status(401).json({ message: "Email hoặc mật khẩu không chính xác." });
    }
    startUserSession(req, res, user);
    res.json({ user: req.authUser, message: "Đăng nhập thành công." });
  } catch (error) {
    console.error("POST /api/auth/login:", error.message);
    res.status(503).json({ message: "Không thể đăng nhập lúc này. Hãy kiểm tra kết nối cơ sở dữ liệu." });
  }
});

// Đổi mật khẩu cho tài khoản đang đăng nhập.
app.post("/api/auth/change-password", async (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({ message: "Vui lòng đăng nhập để đổi mật khẩu." });
  }

  const currentPassword = String(req.body?.currentPassword || "");
  const newPassword = String(req.body?.newPassword || "");
  const confirmPassword = String(req.body?.confirmPassword || "");

  if (!currentPassword || !newPassword || !confirmPassword) {
    return res.status(400).json({ message: "Vui lòng nhập đầy đủ các trường mật khẩu." });
  }
  if (newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 128) {
    return res.status(400).json({ message: "Mật khẩu mới phải có ít nhất 8 ký tự và không vượt quá 128 byte." });
  }
  if (newPassword !== confirmPassword) {
    return res.status(400).json({ message: "Mật khẩu mới nhập lại không khớp." });
  }

  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, req.authUser.id)
      .query("SELECT TOP 1 Id, FullName, Email, PasswordHash FROM dbo.Users WHERE Id = @id");
    const user = result.recordset[0];

    if (!user || !(await verifyPassword(currentPassword, user.PasswordHash))) {
      return res.status(401).json({ message: "Mật khẩu hiện tại không chính xác." });
    }
    if (await verifyPassword(newPassword, user.PasswordHash)) {
      return res.status(400).json({ message: "Mật khẩu mới phải khác mật khẩu hiện tại." });
    }

    const passwordHash = await hashPassword(newPassword);
    await pool.request()
      .input("id", sql.Int, user.Id)
      .input("passwordHash", sql.NVarChar(255), passwordHash)
      .query("UPDATE dbo.Users SET PasswordHash = @passwordHash WHERE Id = @id");

    // Thu hồi các phiên cũ, sau đó tạo lại phiên cho thiết bị hiện tại.
    for (const [token, session] of sessions.entries()) {
      if (session.user.id === user.Id) sessions.delete(token);
    }
    startUserSession(req, res, user);

    return res.json({ message: "Đổi mật khẩu thành công." });
  } catch (error) {
    console.error("POST /api/auth/change-password:", error.message);
    return res.status(503).json({ message: "Không thể đổi mật khẩu lúc này. Vui lòng thử lại." });
  }
});

// Lấy tài khoản đang đăng nhập.
app.get("/api/auth/me", (req, res) => {
  res.json({ user: req.authUser || null });
});

// Đăng xuất.
app.post("/api/auth/logout", (req, res) => {
  const token = readSessionToken(req);
  if (token) sessions.delete(token);
  clearSessionCookie(res);
  res.json({ message: "Đã đăng xuất." });
});

const config = {
  server: process.env.DB_SERVER || "localhost",
  port: Number(process.env.DB_PORT || 1433),
  database: process.env.DB_NAME || "NhaSachMoc",
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  options: {
    encrypt: String(process.env.DB_ENCRYPT).toLowerCase() === "true",
    trustServerCertificate: String(process.env.DB_TRUST_SERVER_CERTIFICATE).toLowerCase() !== "false"
  },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 }
};

let poolPromise;
function getPool() {
  if (!poolPromise) poolPromise = sql.connect(config);
  return poolPromise;
}

// Danh sách sách có tìm kiếm, lọc và sắp xếp bằng tham số SQL an toàn.
app.get("/api/books", async (req, res) => {
  try {
    const pool = await getPool();
    const request = pool.request();
    const q = String(req.query.q || "").trim();
    const category = String(req.query.category || "").trim();
    const publisher = String(req.query.publisher || "").trim();
    const minPrice = Number(req.query.minPrice);
    const maxPrice = Number(req.query.maxPrice);
    const minRating = Number(req.query.minRating);

    request.input("q", sql.NVarChar(200), q);
    request.input("category", sql.NVarChar(80), category);
    request.input("publisher", sql.NVarChar(150), publisher);
    request.input("minPrice", sql.Decimal(12, 2), Number.isFinite(minPrice) ? minPrice : 0);
    request.input("maxPrice", sql.Decimal(12, 2), Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : 999999999);
    request.input("minRating", sql.Decimal(2, 1), Number.isFinite(minRating) ? minRating : 0);

    const sortMap = {
      newest: "CreatedAt DESC",
      popular: "Sold DESC",
      priceAsc: "Price ASC",
      priceDesc: "Price DESC"
    };
    const sort = sortMap[req.query.sort] || "IsBestSeller DESC, CreatedAt DESC";
    const result = await request.query(`
      SELECT Id, Title, Author, Category, Publisher, PublishYear, PageCount,
             Price, OriginalPrice, Rating, ReviewCount, Stock, Sold,
             IsNew, IsBestSeller, CoverUrl, Description
      FROM dbo.Books
      WHERE (@q = N'' OR Title LIKE N'%' + @q + N'%' OR Author LIKE N'%' + @q + N'%')
        AND (@category = N'' OR Category = @category)
        AND (@publisher = N'' OR Publisher = @publisher)
        AND Price BETWEEN @minPrice AND @maxPrice
        AND Rating >= @minRating
      ORDER BY ${sort}`);
    res.json(result.recordset);
  } catch (error) {
    console.error("GET /api/books:", error.message);
    res.status(503).json({ message: "Không thể tải sách. Hãy kiểm tra kết nối SQL Server và cấu hình .env." });
  }
});


app.get("/api/books/:id/reviews", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().input("id", sql.Int, Number(req.params.id))
      .query("SELECT Id, CustomerName, Rating, Comment, CreatedAt FROM dbo.Reviews WHERE BookId = @id ORDER BY CreatedAt DESC");
    res.json(result.recordset);
  } catch (error) {
    console.error("GET reviews:", error.message);
    res.status(503).json({ message: "Không thể tải đánh giá." });
  }
});

app.post("/api/books/:id/reviews", async (req, res) => {
  const name = String(req.body?.customerName || "").trim();
  const comment = String(req.body?.comment || "").trim();
  const rating = Number(req.body?.rating);
  if (!name || name.length > 100 || !comment || comment.length > 1000 || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ message: "Vui lòng nhập tên, nội dung và số sao hợp lệ." });
  }
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("bookId", sql.Int, Number(req.params.id))
      .input("name", sql.NVarChar(100), name)
      .input("rating", sql.TinyInt, rating)
      .input("comment", sql.NVarChar(1000), comment)
      .query(`INSERT INTO dbo.Reviews(BookId, CustomerName, Rating, Comment)
        OUTPUT INSERTED.Id, INSERTED.CustomerName, INSERTED.Rating, INSERTED.Comment, INSERTED.CreatedAt
        VALUES(@bookId, @name, @rating, @comment)`);
    await pool.request().input("bookId", sql.Int, Number(req.params.id))
      .query(`UPDATE dbo.Books SET
        Rating = (SELECT AVG(CAST(Rating AS DECIMAL(3,1))) FROM dbo.Reviews WHERE BookId = @bookId),
        ReviewCount = (SELECT COUNT(*) FROM dbo.Reviews WHERE BookId = @bookId)
        WHERE Id = @bookId`);
    res.status(201).json(result.recordset[0]);
  } catch (error) {
    console.error("POST review:", error.message);
    res.status(400).json({ message: "Không thể lưu đánh giá cho sách này." });
  }
});

app.get("/api/books/:id", async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request()
      .input("id", sql.Int, Number(req.params.id))
      .query("SELECT * FROM dbo.Books WHERE Id = @id");
    if (!result.recordset.length) return res.status(404).json({ message: "Không tìm thấy sách." });
    res.json(result.recordset[0]);
  } catch (error) {
    console.error("GET /api/books/:id:", error.message);
    res.status(503).json({ message: "Không thể truy vấn dữ liệu sách." });
  }
});

// Tạo đơn hàng trong transaction để tồn kho và chi tiết đơn nhất quán.
app.post("/api/orders", async (req, res) => {
  const { customerName, phone, address, paymentMethod, discountCode, items } = req.body || {};
  if (!customerName?.trim() || !phone?.trim() || !address?.trim() ||
      !["COD", "BANK"].includes(paymentMethod) || !Array.isArray(items) ||
      items.length < 1 || items.length > 30) {
    return res.status(400).json({ message: "Vui lòng nhập đầy đủ thông tin giao hàng và sản phẩm." });
  }

  const normalized = items.map(x => ({ id: Number(x.id), quantity: Number(x.quantity) }));
  if (normalized.some(x => !Number.isInteger(x.id) || !Number.isInteger(x.quantity) || x.quantity < 1 || x.quantity > 20)) {
    return res.status(400).json({ message: "Số lượng sản phẩm không hợp lệ." });
  }

  let transaction;
  try {
    const pool = await getPool();
    transaction = new sql.Transaction(pool);
    await transaction.begin();
    const request = new sql.Request(transaction);
    const ids = [...new Set(normalized.map(x => x.id))];
    const booksResult = await request.query(
      `SELECT Id, Title, Price, Stock FROM dbo.Books WITH (UPDLOCK, ROWLOCK) WHERE Id IN (${ids.join(",")})`);
    const books = new Map(booksResult.recordset.map(b => [b.Id, b]));
    let subtotal = 0;
    for (const item of normalized) {
      const book = books.get(item.id);
      if (!book || book.Stock < item.quantity) throw new Error("Sách không tồn tại hoặc không đủ số lượng trong kho.");
      subtotal += Number(book.Price) * item.quantity;
    }
    const validCoupon = String(discountCode || "").trim().toUpperCase() === "GIAM10";
    const discount = validCoupon ? Math.round(subtotal * 0.1) : 0;
    const total = subtotal - discount;

    const orderRequest = new sql.Request(transaction);
    orderRequest.input("name", sql.NVarChar(150), customerName.trim());
    orderRequest.input("phone", sql.NVarChar(30), phone.trim());
    orderRequest.input("address", sql.NVarChar(500), address.trim());
    orderRequest.input("payment", sql.NVarChar(30), paymentMethod);
    orderRequest.input("coupon", sql.NVarChar(30), validCoupon ? "GIAM10" : null);
    orderRequest.input("subtotal", sql.Decimal(12, 2), subtotal);
    orderRequest.input("discount", sql.Decimal(12, 2), discount);
    orderRequest.input("total", sql.Decimal(12, 2), total);
    const inserted = await orderRequest.query(`
      INSERT INTO dbo.Orders(CustomerName, Phone, ShippingAddress, PaymentMethod, DiscountCode, Subtotal, DiscountAmount, Total)
      OUTPUT INSERTED.Id
      VALUES(@name, @phone, @address, @payment, @coupon, @subtotal, @discount, @total)`);
    const orderId = inserted.recordset[0].Id;

    for (const item of normalized) {
      const book = books.get(item.id);
      const itemRequest = new sql.Request(transaction);
      itemRequest.input("orderId", sql.Int, orderId);
      itemRequest.input("bookId", sql.Int, item.id);
      itemRequest.input("quantity", sql.Int, item.quantity);
      itemRequest.input("price", sql.Decimal(12, 2), book.Price);
      await itemRequest.query("INSERT INTO dbo.OrderItems(OrderId, BookId, Quantity, UnitPrice) VALUES(@orderId, @bookId, @quantity, @price)");
      const stockRequest = new sql.Request(transaction);
      stockRequest.input("bookId", sql.Int, item.id);
      stockRequest.input("quantity", sql.Int, item.quantity);
      await stockRequest.query("UPDATE dbo.Books SET Stock = Stock - @quantity, Sold = Sold + @quantity WHERE Id = @bookId");
    }
    await transaction.commit();
    res.status(201).json({ orderId, subtotal, discount, total, message: "Đặt hàng thành công." });
  } catch (error) {
    if (transaction) try { await transaction.rollback(); } catch (_) {}
    console.error("POST /api/orders:", error.message);
    res.status(400).json({ message: error.message || "Không thể tạo đơn hàng." });
  }
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Nhà Sách Mộc đang chạy tại http://localhost:${port}`));