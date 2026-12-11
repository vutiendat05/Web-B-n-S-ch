const state = { books: [], cart: JSON.parse(localStorage.getItem("moc-cart") || "[]"), coupon: "" };
let authUser = null;
const money = value => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(value || 0));
const el = id => document.getElementById(id);
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
let toastTimer;
function toast(message) {
  const node = el("toast"); node.textContent = message; node.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove("show"), 2400);
}
function saveCart() { localStorage.setItem("moc-cart", JSON.stringify(state.cart)); updateCartCount(); }
function updateCartCount() { el("cart-count").textContent = state.cart.reduce((sum, item) => sum + item.quantity, 0); }
async function api(url, options = {}) {
  const response = await fetch(url, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Có lỗi xảy ra.");
  return data;
}
function bookCard(book) {
  const tag = book.IsNew ? "MỚI" : book.OriginalPrice ? "ƯU ĐÃI" : book.IsBestSeller ? "BÁN CHẠY" : "";
  return `<article class="book-card">
    <a href="#book/${book.Id}" class="cover-wrap"><img loading="lazy" src="${escapeHtml(book.CoverUrl)}" alt="Bìa sách ${escapeHtml(book.Title)}" onerror="this.src='https://placehold.co/420x600/F1E7D8/243247?text=Book'">${tag ? `<span class="tag">${tag}</span>` : ""}</a>
    <div class="book-info"><div class="book-author">${escapeHtml(book.Author)}</div><a href="#book/${book.Id}" class="book-title">${escapeHtml(book.Title)}</a>
    <div class="rating">★ ${Number(book.Rating).toFixed(1)} <span>(${book.ReviewCount} đánh giá)</span></div>
    <div class="price-row"><span class="price">${money(book.Price)}</span>${book.OriginalPrice ? `<span class="old-price">${money(book.OriginalPrice)}</span>` : ""}</div>
    <button class="add-btn" data-add="${book.Id}">+ THÊM VÀO GIỎ</button></div></article>`;
}
function renderBooks(target, books) { el(target).innerHTML = books.length ? books.map(bookCard).join("") : '<div class="empty-state">Chưa tìm thấy sách phù hợp.</div>'; }
async function loadBooks() {
  try {
    state.books = await api("/api/books");
    renderBooks("best-sellers", state.books.filter(b => b.IsBestSeller).slice(0, 4));
    renderBooks("new-books", state.books.filter(b => b.IsNew).slice(0, 4));
    renderBooks("sale-books", state.books.filter(b => b.OriginalPrice).slice(0, 4));
    populateFilters(); renderCatalog();
  } catch (error) {
    ["best-sellers","new-books","sale-books","catalog-grid"].forEach(id => { if (el(id)) el(id).innerHTML = `<div class="error-state">${escapeHtml(error.message)}<br>Hãy khởi động API và cấu hình SQL Server theo README.md.</div>`; });
  }
}
function populateFilters() {
  const categories = [...new Set(state.books.map(b => b.Category))].sort();
  const publishers = [...new Set(state.books.map(b => b.Publisher))].sort();
  el("filter-category").innerHTML += categories.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
  el("filter-publisher").innerHTML += publishers.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
}
async function renderCatalog() {
  const params = new URLSearchParams();
  const q = el("search-input").value.trim();
  const values = { q, category: el("filter-category").value, publisher: el("filter-publisher").value,
    minPrice: el("filter-min").value, maxPrice: el("filter-max").value, minRating: el("filter-rating").value, sort: el("sort-select").value };
  Object.entries(values).forEach(([key, value]) => { if (value !== "") params.set(key, value); });
  try {
    const books = await api("/api/books?" + params.toString());
    el("result-count").textContent = `${books.length} đầu sách`;
    renderBooks("catalog-grid", books);
  } catch (error) { el("catalog-grid").innerHTML = `<div class="error-state">${escapeHtml(error.message)}</div>`; }
}
function addToCart(id, quantity = 1) {
  const book = state.books.find(b => b.Id === Number(id));
  if (!book) return toast("Không tìm thấy sách.");
  const existing = state.cart.find(x => x.id === book.Id);
  if (existing) existing.quantity = Math.min(20, existing.quantity + quantity);
  else state.cart.push({ id: book.Id, quantity: Math.min(20, quantity) });
  saveCart(); toast("Đã thêm sách vào giỏ hàng.");
}
async function showDetail(id) {
  try {
    const book = await api("/api/books/" + encodeURIComponent(id));
    const related = state.books.filter(b => b.Category === book.Category && b.Id !== book.Id).slice(0, 4);
    el("detail-content").innerHTML = `
      <div class="detail-layout"><div><img class="detail-cover" src="${escapeHtml(book.CoverUrl)}" alt="Bìa ${escapeHtml(book.Title)}"></div>
      <div class="detail-copy"><span class="eyebrow">${escapeHtml(book.Category)}</span><h1>${escapeHtml(book.Title)}</h1><div class="book-author">Tác giả: ${escapeHtml(book.Author)}</div><div class="rating">★ ${Number(book.Rating).toFixed(1)} <span>(${book.ReviewCount} đánh giá)</span></div>
      <div class="detail-price">${money(book.Price)} ${book.OriginalPrice ? `<small class="old-price">${money(book.OriginalPrice)}</small>` : ""}</div>
      <div class="detail-meta"><div><span>Nhà xuất bản</span><br><b>${escapeHtml(book.Publisher)}</b></div><div><span>Năm xuất bản</span><br><b>${book.PublishYear}</b></div><div><span>Số trang</span><br><b>${book.PageCount}</b></div><div><span>Tình trạng kho</span><br><b>${book.Stock > 0 ? "Còn " + book.Stock + " cuốn" : "Tạm hết hàng"}</b></div></div>
      <p>${escapeHtml(book.Description)}</p><div class="quantity"><button id="detail-minus" type="button">−</button><span id="detail-qty">1</span><button id="detail-plus" type="button">+</button></div>
      <div class="detail-actions"><button class="btn btn-primary" id="detail-add" ${book.Stock < 1 ? "disabled" : ""}>Thêm vào giỏ</button><button class="btn btn-outline" id="detail-buy" ${book.Stock < 1 ? "disabled" : ""}>Mua ngay →</button></div>
      </div></div>
      <section class="section"><div class="section-heading"><div><span class="eyebrow">CÓ THỂ BẠN SẼ THÍCH</span><h2>Sách cùng thể loại</h2></div></div><div class="book-grid">${related.map(bookCard).join("")}</div></section>`;
    el("detail-content").insertAdjacentHTML("beforeend", `
      <section class="section review-section">
        <div class="section-heading"><div><span class="eyebrow">GÓC CHIA SẺ</span><h2>Đánh giá từ độc giả</h2></div></div>
        <div id="reviews-list"><p class="book-author">Đang tải đánh giá...</p></div>
        <form id="review-form" class="checkout-form review-form">
          <h3>Viết đánh giá của bạn</h3>
          <label>Tên hiển thị<input name="customerName" required maxlength="100" placeholder="Tên của bạn"></label>
          <label>Số sao<select name="rating"><option value="5">★★★★★ - Rất hài lòng</option><option value="4">★★★★ - Hài lòng</option><option value="3">★★★ - Bình thường</option><option value="2">★★ - Chưa hài lòng</option><option value="1">★ - Không hài lòng</option></select></label>
          <label>Nhận xét<textarea name="comment" required maxlength="1000" placeholder="Chia sẻ cảm nhận của bạn..."></textarea></label>
          <button class="btn btn-outline" type="submit">Gửi đánh giá</button>
        </form>
      </section>`);
    async function refreshReviews() {
      try {
        const reviews = await api("/api/books/" + book.Id + "/reviews");
        el("reviews-list").innerHTML = reviews.length ? reviews.map(r =>
          `<article class="review-item"><b>${escapeHtml(r.CustomerName)}</b><span class="rating"> ${"★".repeat(r.Rating)}${"☆".repeat(5-r.Rating)}</span><p>${escapeHtml(r.Comment)}</p><small>${new Date(r.CreatedAt).toLocaleDateString("vi-VN")}</small></article>`).join("") : '<p class="book-author">Chưa có đánh giá. Hãy là người đầu tiên chia sẻ nhé!</p>';
      } catch (error) { el("reviews-list").innerHTML = '<p class="book-author">Chưa thể tải đánh giá.</p>'; }
    }
    refreshReviews();
    el("review-form").onsubmit = async event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const payload = Object.fromEntries(form.entries());
      payload.rating = Number(payload.rating);
      const submit = event.currentTarget.querySelector("button[type=submit]");
      submit.disabled = true;
      try {
        await api("/api/books/" + book.Id + "/reviews", { method: "POST", body: JSON.stringify(payload) });
        toast("Cảm ơn bạn đã gửi đánh giá!");
        event.currentTarget.reset();
        await refreshReviews();
      } catch (error) { toast(error.message); }
      finally { submit.disabled = false; }
    };
    let qty = 1;
    el("detail-minus").onclick = () => { qty = Math.max(1, qty - 1); el("detail-qty").textContent = qty; };
    el("detail-plus").onclick = () => { qty = Math.min(Math.max(1, book.Stock), qty + 1); el("detail-qty").textContent = qty; };
    el("detail-add").onclick = () => addToCart(book.Id, qty);
    el("detail-buy").onclick = () => { addToCart(book.Id, qty); location.hash = "cart"; };
  } catch (error) { el("detail-content").innerHTML = `<div class="error-state">${escapeHtml(error.message)}</div>`; }
}
function cartTotals() {
  const subtotal = state.cart.reduce((sum, item) => {
    const book = state.books.find(b => b.Id === item.id); return sum + (book ? Number(book.Price) * item.quantity : 0);
  }, 0);
  const discount = state.coupon === "GIAM10" ? Math.round(subtotal * .1) : 0;
  return { subtotal, discount, total: subtotal - discount };
}
function summaryHtml() {
  const t = cartTotals();
  return `<aside class="summary-card"><h3>Tóm tắt đơn hàng</h3><div class="summary-line"><span>Tạm tính</span><b>${money(t.subtotal)}</b></div><div class="summary-line"><span>Giảm giá ${state.coupon ? "(GIAM10)" : ""}</span><b>−${money(t.discount)}</b></div><div class="summary-line summary-total"><span>Tổng cộng</span><b>${money(t.total)}</b></div></aside>`;
}
function renderCart() {
  const content = el("cart-content");
  if (!state.cart.length) { content.innerHTML = '<div class="empty-state"><h2>Giỏ hàng đang trống</h2><p>Hãy chọn vài cuốn sách bạn yêu thích nhé.</p><a class="btn btn-primary" href="#catalog">Khám phá sách →</a></div>'; return; }
  const items = state.cart.map(item => ({ ...item, book: state.books.find(b => b.Id === item.id) })).filter(x => x.book);
  content.innerHTML = `<div class="cart-layout"><div>${items.map(({book, quantity}) => `
    <article class="cart-item"><img src="${escapeHtml(book.CoverUrl)}" alt=""><div><h3>${escapeHtml(book.Title)}</h3><small>${money(book.Price)}</small><div class="quantity"><button data-qty="${book.Id}" data-delta="-1">−</button><span>${quantity}</span><button data-qty="${book.Id}" data-delta="1">+</button></div></div><div><b>${money(book.Price * quantity)}</b><br><button class="remove-btn" data-remove="${book.Id}">Xóa</button></div></article>`).join("")}
    <div class="coupon-row"><input class="coupon-input" id="coupon-input" placeholder="Mã giảm giá" value="${state.coupon}"><button id="apply-coupon">Áp dụng</button></div><div id="coupon-message" class="book-author"></div><a class="text-link" href="#catalog">← Tiếp tục mua sắm</a></div>
    <div>${summaryHtml()}<button class="btn btn-primary full" id="go-checkout">Tiến hành thanh toán →</button></div></div>`;
  el("apply-coupon").onclick = () => {
    const code = el("coupon-input").value.trim().toUpperCase();
    state.coupon = code === "GIAM10" ? code : "";
    el("coupon-message").textContent = state.coupon ? "Áp dụng thành công: giảm 10%." : "Mã không hợp lệ. Thử mã GIAM10.";
    renderCart();
  };
  el("go-checkout").onclick = () => { location.hash = "checkout"; };
}
function renderCheckout() {
  if (!state.cart.length) { el("checkout-content").innerHTML = '<div class="empty-state">Giỏ hàng của bạn đang trống. <a href="#catalog">Chọn sách</a></div>'; return; }
  el("checkout-content").innerHTML = `<div class="checkout-layout"><form id="checkout-form" class="checkout-form">
    <label>Họ và tên<input name="customerName" required maxlength="150" placeholder="Nguyễn Văn An"></label>
    <label>Số điện thoại<input name="phone" required maxlength="30" pattern="[0-9+ .-]{9,20}" placeholder="09xxxxxxxx"></label>
    <label>Địa chỉ nhận hàng<textarea name="address" required maxlength="500" placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành"></textarea></label>
    <b>Phương thức thanh toán</b><div class="payment-options"><label><input type="radio" name="paymentMethod" value="COD" checked> Thanh toán khi nhận hàng (COD)</label><label><input type="radio" name="paymentMethod" value="BANK"> Chuyển khoản / QR</label></div>
    <button class="btn btn-primary full" type="submit">Xác nhận đặt hàng</button></form><div>${summaryHtml()}<div class="notice">Đơn hàng sẽ được lưu vào hệ thống sau khi bạn xác nhận. Phương thức chuyển khoản hiện là lựa chọn ghi nhận đơn, chưa tích hợp cổng thanh toán tự động.</div></div></div>`;
  el("checkout-form").onsubmit = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    payload.discountCode = state.coupon;
    payload.items = state.cart.map(item => ({ id: item.id, quantity: item.quantity }));
    const submit = event.currentTarget.querySelector("button[type=submit]");
    submit.disabled = true; submit.textContent = "Đang xử lý...";
    try {
      const result = await api("/api/orders", { method: "POST", body: JSON.stringify(payload) });
      state.cart = []; state.coupon = ""; saveCart();
      el("checkout-content").innerHTML = `<div class="empty-state"><h2>Đặt hàng thành công!</h2><p>Mã đơn hàng của bạn: <b>#${result.orderId}</b></p><p>Tổng thanh toán: <b>${money(result.total)}</b></p><a class="btn btn-primary" href="#home">Về trang chủ</a></div>`;
    } catch (error) { toast(error.message); submit.disabled = false; submit.textContent = "Xác nhận đặt hàng"; }
  };
}

function renderAuthActions() {
  const node = el("auth-actions");
  if (!node) return;
  node.innerHTML = authUser
    ? `<a class="auth-link" href="#login">${escapeHtml(authUser.fullName)}</a>`
    : '<a class="auth-link" href="#login">Đăng nhập</a>';
}
async function loadAuth() {
  try {
    const result = await api("/api/auth/me");
    authUser = result.user;
  } catch (_) {
    authUser = null;
  }
  renderAuthActions();
}
function renderAuthPage(mode) {
  const content = el("auth-content");
  if (authUser) {
    content.innerHTML = `
      <div class="auth-card">
        <span class="eyebrow">TÀI KHOẢN NHÀ MỘC</span>
        <h1>Xin chào, ${escapeHtml(authUser.fullName)}!</h1>
        <p>Bạn đang đăng nhập bằng email <b>${escapeHtml(authUser.email)}</b>.</p>
        <form id="change-password-form" class="checkout-form">
          <h2>Đổi mật khẩu</h2>
          <label>Mật khẩu hiện tại<input name="currentPassword" type="password" required autocomplete="current-password"></label>
          <label>Mật khẩu mới<input name="newPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password" placeholder="Ít nhất 8 ký tự"></label>
          <label>Nhập lại mật khẩu mới<input name="confirmPassword" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></label>
          <button class="btn btn-primary full" type="submit">Cập nhật mật khẩu</button>
          <p id="change-password-message" class="auth-message" role="status"></p>
        </form>
        <button class="btn btn-outline full" id="logout-button" type="button">Đăng xuất</button>
        <a class="auth-switch" href="#catalog">Tiếp tục khám phá sách</a>
      </div>`;
    el("change-password-form").onsubmit = async event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      const payload = Object.fromEntries(form.entries());
      const submit = event.currentTarget.querySelector('button[type="submit"]');
      const message = el("change-password-message");
      submit.disabled = true;
      message.textContent = "";
      try {
        const result = await api("/api/auth/change-password", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        event.currentTarget.reset();
        toast(result.message);
        message.textContent = result.message;
      } catch (error) {
        message.textContent = error.message;
      } finally {
        submit.disabled = false;
      }
    };
    el("logout-button").onclick = async () => {
      try {
        await api("/api/auth/logout", { method: "POST" });
        authUser = null;
        renderAuthActions();
        renderAuthPage("login");
        toast("Bạn đã đăng xuất.");
      } catch (error) { toast(error.message); }
    };
    return;
  }

  const isRegister = mode === "register";
  content.innerHTML = `
    <div class="auth-card">
      <span class="eyebrow">CHÀO MỪNG ĐẾN NHÀ SÁCH MỘC</span>
      <h1>${isRegister ? "Tạo tài khoản" : "Đăng nhập"}</h1>
      <p>${isRegister ? "Đăng ký để tạo tài khoản đọc sách của bạn." : "Đăng nhập để tiếp tục hành trình đọc sách."}</p>
      <form id="auth-form" class="checkout-form">
        ${isRegister ? '<label>Họ và tên<input name="fullName" required minlength="2" maxlength="100" autocomplete="name" placeholder="Nguyễn Văn An"></label>' : ""}
        <label>Email<input name="email" type="email" required maxlength="254" autocomplete="email" placeholder="ban@example.com"></label>
        <label>Mật khẩu<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="${isRegister ? "new-password" : "current-password"}" placeholder="Ít nhất 8 ký tự"></label>
        <button class="btn btn-primary full" type="submit">${isRegister ? "Đăng ký" : "Đăng nhập"}</button>
        <p id="auth-message" class="auth-message" role="status"></p>
      </form>
      <p class="auth-switch">${isRegister ? 'Đã có tài khoản? <a href="#login">Đăng nhập</a>' : 'Chưa có tài khoản? <a href="#register">Đăng ký ngay</a>'}</p>
    </div>`;

  el("auth-form").onsubmit = async event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    const submit = event.currentTarget.querySelector('button[type="submit"]');
    const message = el("auth-message");
    submit.disabled = true;
    submit.textContent = isRegister ? "Đang đăng ký..." : "Đang đăng nhập...";
    message.textContent = "";
    try {
      const result = await api(isRegister ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      authUser = result.user;
      renderAuthActions();
      renderAuthPage(mode);
      toast(result.message);
    } catch (error) {
      message.textContent = error.message;
    } finally {
      if (submit.isConnected) {
        submit.disabled = false;
        submit.textContent = isRegister ? "Đăng ký" : "Đăng nhập";
      }
    }
  };
}

function navigate() {
  const hash = location.hash || "#home";
  document.querySelectorAll(".page").forEach(page => page.classList.add("hidden"));
  const route = hash.slice(1);
  if (route.startsWith("book/")) { el("detail-page").classList.remove("hidden"); showDetail(route.split("/")[1]); }
  else if (route === "catalog" || route.startsWith("catalog?")) { const params = new URLSearchParams(route.split("?")[1] || ""); if (params.has("category")) el("filter-category").value = params.get("category"); el("catalog-page").classList.remove("hidden"); renderCatalog(); }
  else if (route === "cart") { el("cart-page").classList.remove("hidden"); renderCart(); }
  else if (route === "checkout") { el("checkout-page").classList.remove("hidden"); renderCheckout(); }
  else if (route === "login" || route === "register") { el("auth-page").classList.remove("hidden"); renderAuthPage(route); }
  else { el("home-page").classList.remove("hidden"); }
  window.scrollTo({ top: 0, behavior: "smooth" });
}
document.addEventListener("click", event => {
  const add = event.target.closest("[data-add]");
  if (add) addToCart(add.dataset.add);
  const remove = event.target.closest("[data-remove]");
  if (remove) { state.cart = state.cart.filter(x => x.id !== Number(remove.dataset.remove)); saveCart(); renderCart(); }
  const qty = event.target.closest("[data-qty]");
  if (qty) {
    const item = state.cart.find(x => x.id === Number(qty.dataset.qty));
    if (item) item.quantity = Math.max(1, Math.min(20, item.quantity + Number(qty.dataset.delta)));
    saveCart(); renderCart();
  }
});
el("search-form").addEventListener("submit", event => { event.preventDefault(); location.hash = "catalog"; renderCatalog(); });
["filter-category","filter-publisher","filter-rating","sort-select"].forEach(id => el(id).addEventListener("change", renderCatalog));
["filter-min","filter-max"].forEach(id => el(id).addEventListener("change", renderCatalog));
el("clear-filters").addEventListener("click", () => {
  ["filter-category","filter-publisher"].forEach(id => el(id).value = "");
  ["filter-min","filter-max"].forEach(id => el(id).value = "");
  el("filter-rating").value = "0"; el("sort-select").value = "newest"; renderCatalog();
});
window.addEventListener("hashchange", navigate);
updateCartCount(); loadAuth(); loadBooks().then(navigate);