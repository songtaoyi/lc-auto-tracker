# Write your MySQL query statement below

SELECT
    customer_id
FROM Customer
Group BY customer_id
Having COUNT(DISTINCT product_key) = (SELECT (COUNT(*)) FROM Product);