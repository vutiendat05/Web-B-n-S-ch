require("dotenv").config();
const express = require("express");
const path = require("path");
const sql = require("mssql");

const app = express();
app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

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