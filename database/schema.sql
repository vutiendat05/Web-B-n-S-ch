IF DB_ID(N'NhaSachMoc') IS NULL
    CREATE DATABASE NhaSachMoc;
GO
USE NhaSachMoc;
GO

IF OBJECT_ID(N'dbo.OrderItems', N'U') IS NOT NULL DROP TABLE dbo.OrderItems;
IF OBJECT_ID(N'dbo.Orders', N'U') IS NOT NULL DROP TABLE dbo.Orders;
IF OBJECT_ID(N'dbo.Reviews', N'U') IS NOT NULL DROP TABLE dbo.Reviews;
IF OBJECT_ID(N'dbo.Books', N'U') IS NOT NULL DROP TABLE dbo.Books;
GO

CREATE TABLE dbo.Books (
    Id INT IDENTITY(1,1) PRIMARY KEY,
    Title NVARCHAR(200) NOT NULL,
    Author NVARCHAR(150) NOT NULL,
    Category NVARCHAR(80) NOT NULL,
    Publisher NVARCHAR(150) NOT NULL,
    PublishYear INT NOT NULL,
    PageCount INT NOT NULL,
    Price DECIMAL(12,2) NOT NULL,
    OriginalPrice DECIMAL(12,2) NULL,
    Rating DECIMAL(2,1) NOT NULL DEFAULT 5,
    ReviewCount INT NOT NULL DEFAULT 0,
    Stock INT NOT NULL DEFAULT 0,
    Sold INT NOT NULL DEFAULT 0,
    IsNew BIT NOT NULL DEFAULT 0,
    IsBestSeller BIT NOT NULL DEFAULT 0,
    CoverUrl NVARCHAR(500) NOT NULL,
    Description NVARCHAR(MAX) NOT NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE dbo.Reviews (
    Id INT IDENTITY(1,1) PRIMARY KEY,
    BookId INT NOT NULL REFERENCES dbo.Books(Id),
    CustomerName NVARCHAR(100) NOT NULL,
    Rating TINYINT NOT NULL CHECK (Rating BETWEEN 1 AND 5),
    Comment NVARCHAR(1000) NOT NULL,
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE dbo.Orders (
    Id INT IDENTITY(1,1) PRIMARY KEY,
    CustomerName NVARCHAR(150) NOT NULL,
    Phone NVARCHAR(30) NOT NULL,
    ShippingAddress NVARCHAR(500) NOT NULL,
    PaymentMethod NVARCHAR(30) NOT NULL,
    DiscountCode NVARCHAR(30) NULL,
    Subtotal DECIMAL(12,2) NOT NULL,
    DiscountAmount DECIMAL(12,2) NOT NULL DEFAULT 0,
    Total DECIMAL(12,2) NOT NULL,
    Status NVARCHAR(30) NOT NULL DEFAULT N'Chờ xác nhận',
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE dbo.OrderItems (
    Id INT IDENTITY(1,1) PRIMARY KEY,
    OrderId INT NOT NULL REFERENCES dbo.Orders(Id),
    BookId INT NOT NULL REFERENCES dbo.Books(Id),
    Quantity INT NOT NULL CHECK (Quantity > 0),
    UnitPrice DECIMAL(12,2) NOT NULL
);

INSERT INTO dbo.Books
(Title, Author, Category, Publisher, PublishYear, PageCount, Price, OriginalPrice, Rating, ReviewCount, Stock, Sold, IsNew, IsBestSeller, CoverUrl, Description)
VALUES
(N'Tôi thấy hoa vàng trên cỏ xanh', N'Nguyễn Nhật Ánh', N'Văn học', N'NXB Trẻ', 2018, 378, 110000, 125000, 4.9, 328, 45, 920, 0, 1, N'https://placehold.co/420x600/F1E7D8/243247?text=Hoa+Vang', N'Câu chuyện tuổi thơ trong trẻo ở một làng quê miền Trung, kể về tình cảm gia đình, tình bạn và những rung động đầu đời.'),
(N'Mắt biếc', N'Nguyễn Nhật Ánh', N'Văn học', N'NXB Trẻ', 2019, 278, 98000, 115000, 4.8, 291, 32, 810, 0, 1, N'https://placehold.co/420x600/E8E2D6/243247?text=Mat+Biec', N'Một câu chuyện tình cảm nhẹ nhàng, sâu lắng về ký ức, tình yêu và những điều không thể nói thành lời.'),
(N'Đắc nhân tâm', N'Dale Carnegie', N'Kỹ năng sống', N'NXB Tổng hợp TP.HCM', 2020, 320, 86000, NULL, 4.7, 512, 60, 1200, 0, 1, N'https://placehold.co/420x600/E7E9DF/243247?text=Dac+Nhan+Tam', N'Những nguyên tắc giao tiếp và ứng xử giúp xây dựng mối quan hệ tích cực trong cuộc sống.'),
(N'Tư duy nhanh và chậm', N'Daniel Kahneman', N'Tâm lý học', N'NXB Thế Giới', 2021, 612, 175000, 199000, 4.8, 184, 24, 430, 1, 0, N'https://placehold.co/420x600/E9E1D8/243247?text=Tu+Duy', N'Khám phá hai hệ thống tư duy chi phối cách con người đánh giá, lựa chọn và ra quyết định.'),
(N'Nhà giả kim', N'Paulo Coelho', N'Văn học', N'NXB Hội Nhà Văn', 2022, 228, 79000, NULL, 4.8, 406, 55, 980, 0, 1, N'https://placehold.co/420x600/E7DCCB/243247?text=Nha+Gia+Kim', N'Hành trình theo đuổi ước mơ và khám phá kho báu của một chàng chăn cừu trẻ.'),
(N'Clean Code', N'Robert C. Martin', N'Công nghệ', N'Prentice Hall', 2008, 464, 285000, 320000, 4.9, 96, 18, 210, 0, 0, N'https://placehold.co/420x600/DDE6E8/243247?text=Clean+Code', N'Các nguyên tắc và thực hành viết mã nguồn rõ ràng, dễ bảo trì dành cho lập trình viên.'),
(N'Python cơ bản', N'Phạm Văn Tĩnh', N'Công nghệ', N'NXB Thông Tin và Truyền Thông', 2023, 286, 125000, NULL, 4.5, 73, 40, 165, 1, 0, N'https://placehold.co/420x600/E1E8DD/243247?text=Python', N'Giới thiệu nền tảng Python qua các ví dụ thực hành phù hợp với người mới bắt đầu.'),
(N'Cha giàu cha nghèo', N'Robert T. Kiyosaki', N'Kinh tế', N'NXB Trẻ', 2021, 312, 99000, 119000, 4.6, 245, 38, 640, 0, 1, N'https://placehold.co/420x600/E9E0D2/243247?text=Cha+Giau', N'Chia sẻ góc nhìn về giáo dục tài chính, tài sản và cách suy nghĩ về tiền bạc.'),
(N'Cho tôi xin một vé đi tuổi thơ', N'Nguyễn Nhật Ánh', N'Văn học', N'NXB Trẻ', 2020, 208, 75000, NULL, 4.9, 358, 42, 770, 0, 0, N'https://placehold.co/420x600/E5E8DD/243247?text=Tuoi+Tho', N'Tác phẩm gợi lại thế giới tuổi thơ qua góc nhìn hóm hỉnh và giàu cảm xúc.'),
(N'Dế Mèn phiêu lưu ký', N'Tô Hoài', N'Thiếu nhi', N'NXB Kim Đồng', 2022, 220, 68000, 80000, 4.8, 167, 50, 520, 1, 0, N'https://placehold.co/420x600/E6E4D4/243247?text=De+Men', N'Cuộc phiêu lưu của Dế Mèn với nhiều bài học về tình bạn, lòng dũng cảm và sự trưởng thành.');
GO