# Write your MySQL query statement below
WITH OrderGroup AS(
    SELECT
        product_id,
        SUM(unit) AS unit
    FROM Orders
    WHERE order_date BETWEEN '2020-02-01' AND '2020-02-29'
    GROUP BY product_id
    HAVING SUM(unit) >= 100
)
SELECT
    p.product_name,
    o.unit
FROM OrderGroup o
INNER JOIN Products p
    ON p.product_id = o.product_id;