# Write your MySQL query statement below
SELECT
    id,
    COALESCE(CASE 
        WHEN MOD(id, 2) = 1 THEN LEAD(student)OVER(ORDER BY id)
        WHEN Mod(id, 2) = 0 THEN LAG(student) OVER(ORDER BY id) END,student) AS student
FROM Seat
ORDER BY id ASC