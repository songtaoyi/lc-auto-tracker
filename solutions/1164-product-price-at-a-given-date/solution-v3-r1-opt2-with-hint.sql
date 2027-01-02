-- # Write your MySQL query statement below
-- WITH ProductWithRank AS(
--     SELECT 
--         product_id,
--         new_price,
--         ROW_NUMBER() OVER(
--             PARTITION BY product_id 
--             ORDER BY change_date DESC) AS rank_to_target_date
--     FROM Products
--     WHERE change_date <= '2019-08-16'
-- )

-- SELECT 
--     product_id,
--     new_price AS price 
-- FROM ProductWithRank 
-- WHERE rank_to_target_date = 1

-- UNION ALL

-- SELECT
--     DISTINCT product_id,
--     10 AS price
-- FROM Products p
-- WHERE NOT EXISTS (
--     SELECT 1
--     FROM ProductWithRank r
--     WHERE r.product_id = p.product_id
--     );

WITH RankedProducts AS (
    SELECT
        product_id,
        CASE WHEN change_date <= '2019-08-16' THEN new_price ELSE 10 END AS price,
        ROW_NUMBER() OVER (
            PARTITION BY product_id
            ORDER BY
                CASE WHEN change_date <= '2019-08-16' THEN 0 ELSE 1 END ASC,
                change_date DESC
        ) AS rn
    FROM Products
)
SELECT product_id, price
FROM RankedProducts
WHERE rn = 1;
