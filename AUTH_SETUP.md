# Hướng dẫn đăng ký và đăng nhập

## 1. Tạo bảng tài khoản trong SQL Server

1. Mở SQL Server Management Studio (SSMS), kết nối tới SQL Server đang dùng cho website.
2. Chọn **File > Open > File** và mở `database/auth-schema.sql`.
3. Kiểm tra database `NhaSachMoc` đã tồn tại, sau đó nhấn **Execute**.
4. Chạy truy vấn sau để xác nhận bảng đã được tạo:

```sql
USE NhaSachMoc;
SELECT TOP 10 Id, FullName, Email, CreatedAt FROM dbo.Users;
```

Script chỉ tạo bảng nếu bảng chưa tồn tại, không xóa dữ liệu tài khoản cũ.

## 2. Chạy website

Đảm bảo file `.env` đã cấu hình kết nối SQL Server như README hiện tại, sau đó chạy:

```powershell
npm start
```

Mở `http://localhost:3000`, chọn **Đăng nhập** ở góc trên. Từ màn hình đăng nhập có liên kết sang **Đăng ký ngay**.

## 3. API tài khoản

- `POST /api/auth/register`: đăng ký với `fullName`, `email`, `password`.
- `POST /api/auth/login`: đăng nhập với `email`, `password`.
- `GET /api/auth/me`: lấy tài khoản của phiên hiện tại.
- `POST /api/auth/logout`: đăng xuất.

Mật khẩu được băm bằng scrypt và không lưu dưới dạng văn bản rõ. Phiên đăng nhập dùng cookie HttpOnly, SameSite=Lax.

## 4. Lưu ý về phiên đăng nhập

Phiên hiện được lưu trong bộ nhớ của tiến trình Node.js để phù hợp với môi trường chạy local/đồ án. Khi khởi động lại server, người dùng cần đăng nhập lại. Nếu triển khai thực tế, cần chuyển session sang kho lưu trữ bền vững (ví dụ SQL/Redis), bật HTTPS, bổ sung giới hạn số lần đăng nhập và quy trình xác minh email/khôi phục mật khẩu.
