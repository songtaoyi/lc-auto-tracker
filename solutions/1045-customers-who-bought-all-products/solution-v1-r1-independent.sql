# Write your MySQL query statement below
WITH ProductCount AS(
    SELECT COUNT(DISTINCT product_key) AS product_count
    FROM PRODUCT
)

-- SELECT (ProductCount)

SELECT
    c.customer_id
FROM Customer c
CROSS JOIN ProductCount p
Group BY c.customer_id, p.product_count
Having COUNT(DISTINCT c.product_key) = p.product_count