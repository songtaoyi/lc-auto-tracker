# Write your MySQL query statement below
WITH ProductWithRank AS(
SELECT 
    product_id,
    new_price,
    RANK() OVER(
        PARTITION BY product_id 
        ORDER BY change_date DESC) AS rank_to_target_date
FROM Products
WHERE change_date <= '2019-08-16'
)

SELECT 
    product_id,
    new_price AS price 
FROM ProductWithRank 
WHERE rank_to_target_date = 1
UNION
SELECT
    DISTINCT product_id,
    10 AS price
FROM Products
WHERE product_id NOT IN (
    SELECT 
    DISTINCT product_id 
    FROM ProductWithRank
    ) 
