USE NhaSachMoc;
GO

-- Bảng tài khoản: không xóa dữ liệu người dùng khi chạy lại script.
IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        FullName NVARCHAR(100) NOT NULL,
        Email NVARCHAR(254) NOT NULL,
        PasswordHash NVARCHAR(255) NOT NULL,
        CreatedAt DATETIME2 NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT SYSDATETIME()
    );

    CREATE UNIQUE INDEX UX_Users_Email ON dbo.Users(Email);
END;
GO
