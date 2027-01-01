# Write your MySQL query statement below
-- WHERE row_num > 1
WITH PersonGroupByEmail AS(
SELECT 
    MIN(id) AS keep_id
FROM Person
GROUP BY email
)

DELETE FROM Person
WHERE id NOT IN (SELECT keep_id FROM PersonGroupByEmail);

