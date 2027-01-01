# Write your MySQL query statement below
WITH ManagerList AS(SELECT 
    managerId
FROM Employee
GROUP BY managerId
HAVING COUNT(managerId) >=5
)
SELECT e.name FROM(
    ManagerList m
)
INNER JOIN Employee e
    ON m.managerId = e.id 
