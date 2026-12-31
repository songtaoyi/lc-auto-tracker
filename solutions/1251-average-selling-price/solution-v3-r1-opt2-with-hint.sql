# Write your MySQL query statement below
-- CASE 里重复写了三次 COALESCE(SUM(u.units), 0)：其实用 COALESCE 包在最外面 + NULLIF(SUM(u.units), 0) 就能一行搞定除零和 NULL 兜底，不用写那么长的 CASE。
-- 注意 PostgreSQL 整数除法坑：如果面试官用的是 PostgreSQL 或 SQL Server，两个整数 SUM 相除会直接截断成整数（3 / 2 = 1），需要乘以 1.0（MySQL 没这个问题）。
-- 细节：ON 后面的外层括号可以去掉，末尾补上分号 ;。
-- SELECT
--     p.product_id,
--     COALESCE(ROUND(SUM(p.price * u.units) * 1.0 / NULLIF(SUM(u.units), 0),2), 0) AS average_price
-- FROM Prices p
-- LEFT JOIN UnitsSold u
--     ON (p.product_id = u.product_id
--         AND u.purchase_date BETWEEN p.start_date AND p.end_date)
-- GROUP BY p.product_id;

-- 计算每个商品的加权平均售价（单位：与 Prices.price 一致）
-- 工业级写法
WITH sales_agg AS (
    SELECT
        p.product_id,
        SUM(p.price * u.units) AS total_revenue,
        SUM(u.units)           AS total_units
    FROM Prices AS p
    LEFT JOIN UnitsSold AS u
        ON p.product_id = u.product_id
       AND u.purchase_date BETWEEN p.start_date AND p.end_date
    GROUP BY p.product_id
)

SELECT
    product_id,
    COALESCE(
        ROUND(total_revenue * 1.0 / NULLIF(total_units, 0), 2),
        0
    ) AS average_price
FROM sales_agg;
