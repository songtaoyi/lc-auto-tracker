# Write your MySQL query statement below
SELECT customer_id, COUNT(customer_id) AS count_no_trans
FROM Visits v
WHERE NOT EXISTS (
    SELECT visit_id
    FROM Transactions
    WHERE v.visit_id = Transactions.visit_id
)
GROUP BY customer_id
