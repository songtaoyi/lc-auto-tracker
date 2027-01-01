# Write your MySQL query statement below
--   SELECT MAX(num) AS num
--   FROM(
--     SELECT num
--     FROM MyNumbers
--     GROUP BY num
--     HAVING COUNT(num) = 1
--   ) AS t;

-- GROUP BY num HAVING COUNT(num) = 1 之后，直接写 SELECT MAX(num) 不行，因为 MAX() 会被限制在每个分组内，导致把所有单次数字全输出，且空集时返回 0 行而非 NULL。
-- 直接用 ORDER BY num DESC LIMIT 1 在没有单次数字时同样会返回 0 行（空表），而不是 NULL。
SELECT (
    SELECT num
    FROM MyNumbers
    GROUP BY num
    HAVING COUNT(num) = 1
    ORDER BY num DESC
    LIMIT 1
) AS num;
