# Write your MySQL query statement below
WITH Teacher_Subject AS(
    SELECT 
        *
    FROM Teacher
    GROUP BY teacher_id, subject_id
)
SELECT
    teacher_id,
    COUNT(*) AS cnt
FROM Teacher_Subject
GROUP BY teacher_id