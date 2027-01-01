# Write your MySQL query statement below
-- SELECT 
--     e1.employee_id
-- FROM Employees e1
-- LEFT JOIN Employees e2
--     ON e1.manager_id = e2.employee_id
-- WHERE 
--     e1.salary < 30000 
--     AND e1.manager_id IS NOT NULL
--     AND e2.employee_id IS NULL
-- ORDER BY e1.employee_id

-- 为什么好：和 LEFT JOIN ... IS NULL 底层通常会生成一模一样的执行计划（Anti-Join），但语义更精准——“存在/不存在”比“先左连接再判空”更容易让读代码的人一眼看懂。

SELECT e1.employee_id
FROM Employees e1
WHERE e1.salary < 30000
  AND e1.manager_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM Employees e2
      WHERE e2.employee_id = e1.manager_id
  )
ORDER BY e1.employee_id;
