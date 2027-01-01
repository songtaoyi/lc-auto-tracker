# Write your MySQL query statement below
-- SELECT 
--     employee_id,
--     department_id
-- FROM Employee
-- WHERE primary_flag = 'Y'
-- UNION
-- SELECT 
--     employee_id,
--     MAX(department_id) AS department_id
-- FROM Employee
-- GROUP BY employee_id
-- HAVING COUNT(department_id) = 1;

WITH cte AS(
    SELECT 
        employee_id,
        department_id,
        primary_flag,
        COUNT(*) OVER(PARTITION BY employee_id) AS dept_cnt
    FROM Employee
)
SELECT
    employee_id,
    department_id
FROM cte
WHERE primary_flag = 'Y'
    OR dept_cnt = 1