# Write your MySQL query statement below
WITH ConfirmDetail AS (
    SELECT 
        user_id,
        ROUND(1.0 * SUM(CASE WHEN action = 'confirmed' THEN 1 ELSE 0 END)/ COUNT(action), 2) AS confirmation_rate
    FROM Confirmations
    GROUP BY user_id
)

SELECT 
    s.user_id,
    COALESCE(c.confirmation_rate, 0) AS confirmation_rate
FROM Signups s
LEFT JOIN ConfirmDetail c
    ON s.user_id = c.user_id