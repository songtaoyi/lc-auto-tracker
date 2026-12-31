# Write your MySQL query statement below
-- 你写了 CROSS JOIN TotalUser，但在 SELECT 里用了 total_user_num 却没把它放进 GROUP BY。MySQL 默认允许这种写法（或者依赖函数依赖推断），但在 PostgreSQL / SQL Server 里通常会直接报错：column "total_user_num" must appear in the GROUP BY clause or be used in an aggregate function。
WITH TotalUser AS(
    SELECT COUNT(*) AS total_user_num
    FROM Users
)

SELECT 
    r.contest_id,
    ROUND(COALESCE(COUNT(*)*100.0 / NULLIF(MAX(t.total_user_num), 0),0), 2) AS percentage
FROM Register r
CROSS JOIN TotalUser t
GROUP BY r.contest_id
ORDER BY percentage DESC, r.contest_id ASC;