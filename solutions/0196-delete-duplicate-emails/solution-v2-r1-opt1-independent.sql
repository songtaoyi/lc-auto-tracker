# Write your MySQL query statement below
-- WHERE row_num > 1
-- 写法 1：自连接 DELETE（LeetCode 196 最推荐、最标准）

-- 直接用 DELETE p1 FROM Person p1 JOIN Person p2：
-- 写法 2：如果你就是想用 NOT IN（套一层派生表物化结果）
-- 在 MySQL 里，把 SELECT MIN(id) 再包一层子查询，强迫 MySQL 先把结果物化成一张临时表（相当于 C++ 里先把要保留的 id 存进另一个 unordered_set，再删原数组）：

-- DELETE FROM Person
-- WHERE id NOT IN (
--     SELECT id FROM (
--         SELECT MIN(id) AS id
--         FROM Person
--         GROUP BY email
--     ) AS tmp
-- );

DELETE p1
FROM Person p1
JOIN Person p2
  ON p1.email = p2.email
 AND p1.id > p2.id;
