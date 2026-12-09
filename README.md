# Nhà Sách Mộc

Website bán sách trực tuyến với frontend HTML/CSS/JavaScript thuần, backend Node.js/Express và cơ sở dữ liệu Microsoft SQL Server.

## Chức năng
- Trang chủ với banner, sách bán chạy, sách mới và sách ưu đãi.
- Danh mục sách: tìm theo tên/tác giả, lọc thể loại/nhà xuất bản/khoảng giá/đánh giá và sắp xếp.
- Chi tiết sách: thông tin xuất bản, tồn kho, mô tả, đánh giá và sách liên quan.
- Giỏ hàng lưu bằng localStorage, chỉnh số lượng, xóa sản phẩm và mã giảm giá GIAM10.
- Thanh toán COD hoặc chuyển khoản/QR; đơn hàng được lưu vào SQL Server.
- Giao diện responsive cho desktop và mobile.

## Yêu cầu
- Node.js 18 trở lên
- Microsoft SQL Server (local hoặc remote)
- SQL Server Management Studio (khuyến nghị)

## Cài đặt
1. Tạo database bằng cách mở và chạy toàn bộ file `database/schema.sql` trong SQL Server.
2. Cài thư viện:
   ```bash
   npm install
   ```
3. Sao chép `.env.example` thành `.env`, sau đó cập nhật thông tin SQL Server:
   ```env
   PORT=3000
   DB_SERVER=localhost
   DB_PORT=1433
   DB_NAME=NhaSachMoc
   DB_USER=sa
   DB_PASSWORD=YourStrongPassword
   DB_ENCRYPT=false
   DB_TRUST_SERVER_CERTIFICATE=true
   ```
   Backend hiện dùng SQL Server Authentication (`DB_USER` và `DB_PASSWORD`). Hãy bật TCP/IP và SQL Server Authentication trong cấu hình SQL Server nếu cần.
4. Chạy:
   ```bash
   npm start
   ```
5. Mở http://localhost:3000

## API chính
- `GET /api/books`: danh sách sách; hỗ trợ `q`, `category`, `publisher`, `minPrice`, `maxPrice`, `minRating`, `sort`.
- `GET /api/books/:id`: chi tiết sách.
- `GET /api/books/:id/reviews`: danh sách đánh giá của sách.
- `POST /api/books/:id/reviews`: gửi đánh giá và cập nhật điểm trung bình.
- `POST /api/orders`: tạo đơn hàng, lưu chi tiết và cập nhật tồn kho.

## Ghi chú
- Frontend gọi API cùng origin; không kết nối SQL Server trực tiếp từ trình duyệt.
- Ảnh bìa sử dụng URL ảnh placeholder từ placehold.co để website hiển thị ngay. Có thể thay bằng ảnh bìa được cấp phép.
- Mã giảm giá mẫu: `GIAM10` (giảm 10% tiền sách).
- Đây là bản nền tảng phục vụ học tập/đồ án. Trước khi triển khai thật cần bổ sung đăng nhập, phân quyền quản trị, xác thực đầu vào nâng cao, HTTPS, chống spam và tích hợp cổng thanh toán thực tế.