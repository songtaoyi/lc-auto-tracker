# Write your MySQL query statement below
WITH AccumulateWeight AS(
    SELECT 
        person_name,
        SUM(weight) OVER(ORDER BY turn) AS total
    FROM Queue
    ORDER BY turn ASC
)

SELECT 
    person_name
FROM AccumulateWeight
WHERE total <= 1000
    ORDER BY total DESC
LIMIT 1;