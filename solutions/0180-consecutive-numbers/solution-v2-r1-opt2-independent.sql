# Write your MySQL query statement below
-- SELECT 
--     DISTINCT(l1.num) AS ConsecutiveNums 
-- FROM Logs l1
-- INNER JOIN Logs l2
--     ON l1.id + 1 = l2.id
--         AND l1.num = l2.num
-- INNER JOIN Logs l3
--     ON l1.id + 2 = l3.id
--         AND l1.num = l3.num

-- WITH cte AS (
--     SELECT
--         num,
--         LEAD(num, 1) OVER (ORDER BY id) AS next_1,
--         LEAD(num, 2) OVER (ORDER BY id) AS next_2
--     FROM Logs
-- )
-- SELECT DISTINCT num AS ConsecutiveNums
-- FROM cte
-- WHERE num = next_1
--   AND num = next_2;


-- 3. 如果面试官追问“连续 N 次（比如 N = 100）”怎么办？
-- 当 N 很大的时候，既不能写 N 个 JOIN，也不能写 N 个 LEAD。标准解法是经典的 “等差数列 / 连续区间分组（Gaps and Islands）” 套路：


WITH grouped AS (
    SELECT
        id,
        num,
        ROW_NUMBER() OVER (ORDER BY id)
        - ROW_NUMBER() OVER (PARTITION BY num ORDER BY id) AS grp
    FROM Logs
)
SELECT DISTINCT num AS ConsecutiveNums
FROM grouped
GROUP BY num, grp
HAVING COUNT(*) >= 3;  -- 想查连续 N 次，直接把 3 改成 N 就行
