# Write your MySQL query statement below
-- REGEXP_LIKE(expr, pat [, match_type]) 如果不传第三个参数，默认行为取决于当前列（或连接）的排序规则（Collation）：

-- 默认情况（通常是 utf8mb4_0900_ai_ci 或 utf8mb4_general_ci）：结尾的 ci 就是 case-insensitive（不区分大小写）。所以不传第三个参数时，默认等同于传了 'i'。
-- 传 'c'：强制覆盖默认设置，改成区分大小写（case-sensitive）。
-- 传 'i'：显式指定不区分大小写（case-insensitive）。
SELECT 
    user_id,
    name,
    mail
FROM Users
WHERE REGEXP_LIKE(mail, '^[a-zA-Z][a-zA-Z0-9_.-]*@leetcode\\.com$', 'c')