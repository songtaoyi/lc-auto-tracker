# Write your MySQL query statement below

-- GROUP BY country, month 的方言兼容性
-- 在 MySQL 里，允许 GROUP BY 直接引用 SELECT 里定义的别名 month。
-- 但在严格的 ANSI SQL / SQL Server / Oracle 里，执行顺序是 GROUP BY 先于 SELECT，不支持直接写别名 month。如果追求完全跨数据库通用，可以写成 GROUP BY DATE_FORMAT(trans_date, '%Y-%m'), country（或者用 WITH 先把 month 算出来）。

SELECT
    DATE_FORMAT(trans_date,'%Y-%m') AS month,
    country,
    COUNT(*) AS trans_count,
    SUM(CASE WHEN state = 'approved' THEN 1 ELSE 0 END) AS approved_count,
    SUM(amount) AS trans_total_amount,
    SUM(CASE WHEN state = 'approved' THEN amount ELSE 0 END) AS approved_total_amount
FROM Transactions
GROUP BY country, DATE_FORMAT(trans_date, '%Y-%m');