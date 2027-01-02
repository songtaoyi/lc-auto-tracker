# Write your MySQL query statement below
WITH AccumulateWeight AS(
    SELECT 
        person_name,
        turn,
        SUM(weight) OVER(ORDER BY turn) AS total
    FROM Queue
)

SELECT 
    person_name
FROM AccumulateWeight
WHERE total <= 1000
    ORDER BY turn DESC
LIMIT 1;