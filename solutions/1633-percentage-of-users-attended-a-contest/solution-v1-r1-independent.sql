# Write your MySQL query statement below
WITH TotalUser AS(
    SELECT COUNT(*) AS total_user_num
    FROM Users
)

SELECT 
    contest_id,
    ROUND(COUNT(*)/total_user_num*100, 2) AS percentage
FROM Register
CROSS JOIN TotalUser
GROUP BY contest_id
ORDER BY percentage DESC, contest_id ASC;