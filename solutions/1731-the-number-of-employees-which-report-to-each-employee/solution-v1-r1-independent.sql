# Write your MySQL query statement below
SELECT
    e1.reports_to AS employee_id,
    e2.name AS name,
    COUNT(*) AS reports_count,
    ROUND(AVG(e1.age),0) AS average_age
FROM Employees e1
LEFT JOIN Employees e2
    ON e1.reports_to = e2.employee_id
GROUP BY e1.reports_to
HAVING e1.reports_to IS NOT NULL
ORDER BY employee_id