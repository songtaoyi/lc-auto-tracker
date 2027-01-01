# Write your MySQL query statement below
WITH FirstYear AS( 
    SELECT
        product_id,
        MIN(year) AS first_year
    FROM Sales
    GROUP BY product_id
)

SELECT 
    s.product_id,
    f.first_year,
    s.quantity,
    s.price
FROM FirstYear f
INNER JOIN Sales s
    ON f.product_id = s.product_id
    AND f.first_year = s.year;


#少扫一次表的写法

-- WITH RankedSales AS (
--     SELECT
--         product_id,
--         year AS first_year,
--         quantity,
--         price,
--         RANK() OVER (PARTITION BY product_id ORDER BY year ASC) AS rk
--     FROM Sales
-- )
-- SELECT product_id, first_year, quantity, price
-- FROM RankedSales
-- WHERE rk = 1;
